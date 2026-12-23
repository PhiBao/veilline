// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {FHE, ebool, euint32, euint64, externalEuint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaBscConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {CreditRules} from "./lib/CreditRules.sol";
import {IConfidentialERC7984} from "./interfaces/IConfidentialERC7984.sol";

contract VeillinePoolV2 is ZamaBscConfig, CreditRules {
    struct Account {
        euint32 score;
        euint64 creditLimit;
        euint64 deposit;
        euint64 debt;
        euint64 principal;
        euint64 lastWithdrawn;
        bool opened;
        bool loanActive;
        bool repayPending;
        bool defaultPending;
        uint32 repaidCount;
        uint32 defaultCount;
        uint64 dueDate;
        uint64 drawTime;
        uint64 repaySubmittedAt;
        ebool pendingClosedBit;
        ebool pendingDefaultBit;
        // V2 additions:
        bool merchantPending;
        bool eligibilityPending;
        uint64 nextDrawAt;
        uint64 pendingInvoiceId;
        ebool pendingMerchantBit;
        ebool pendingEligibilityBit;
        bool lastEligibilityPassed;
        uint64 lastEligibilityAt;
        uint32 eligibilityChecks;
    }

    /// Invoice status: 0 Open, 1 Paid, 2 Failed (ineligible), 3 Processing (KMS bit awaited).
    struct Invoice {
        address merchant;
        address borrower;
        uint64 amount;
        uint32 requiredScore;
        uint8 status;
        bytes32 bitHandle;
        uint64 createdAt;
        uint64 settledAt;
    }

    struct InvoiceView {
        address merchant;
        address borrower;
        uint64 amount;
        uint32 requiredScore;
        uint8 status;
        bytes32 bitHandle;
        uint64 createdAt;
        uint64 settledAt;
    }

    struct Activity {
        address account;
        uint8 kind;
        uint64 timestamp;
    }

    struct AccountView {
        bool opened;
        uint32 repaidCount;
        uint32 defaultCount;
        bool loanActive;
        bool repayPending;
        bool defaultPending;
        uint64 dueDate;
        uint64 drawTime;
        uint64 repaySubmittedAt;
        bytes32 score;
        bytes32 creditLimit;
        bytes32 deposit;
        bytes32 debt;
        bytes32 principal;
        bytes32 lastWithdrawn;
        bytes32 pendingClosedBit;
        bytes32 pendingDefaultBit;
        // V2 additions (appended: keeps V1 tuple indexes stable):
        bool merchantPending;
        bool eligibilityPending;
        uint64 nextDrawAt;
        uint64 pendingInvoiceId;
        bool lastEligibilityPassed;
        uint64 lastEligibilityAt;
        uint32 eligibilityChecks;
        bytes32 pendingMerchantBit;
        bytes32 pendingEligibilityBit;
    }

    struct PoolCounters {
        uint64 totalLoans;
        uint64 totalRepaid;
        uint64 totalDefaults;
        uint64 totalDeposits;
        uint64 totalWithdrawals;
    }

    IConfidentialERC7984 public immutable token;

    euint64 private _totalLiquidity;
    euint64 private _totalOutstanding;
    mapping(address => Account) private _accounts;
    mapping(uint64 => Invoice) private _invoices;
    uint64 private _invoiceCount;
    PoolCounters private _counters;
    Activity[ACTIVITY_CAP] private _activity;
    uint64 private _activityCount;
    uint256 private _lock = 1;

    event AccountOpened(address indexed account);
    event Deposited(address indexed account);
    event Withdrawn(address indexed account, euint64 amount);
    event LoanOpened(address indexed account, uint64 dueDate, uint64 termSeconds);
    event RepayCheckRequested(address indexed account, bytes32 bitHandle);
    event LoanRepaid(address indexed account);
    event RepayPartialFinalized(address indexed account);
    event DefaultCheckRequested(address indexed account, bytes32 bitHandle);
    event DefaultCheckCleared(address indexed account);
    event LoanDefaulted(address indexed account);
    event InvoiceCreated(uint64 indexed invoiceId, address indexed merchant, uint64 amount, uint32 requiredScore);
    event MerchantCheckRequested(uint64 indexed invoiceId, address indexed borrower, bytes32 bitHandle);
    event MerchantPaid(uint64 indexed invoiceId, address indexed borrower);
    event MerchantFailed(uint64 indexed invoiceId, address indexed borrower);
    event EligibilityRequested(address indexed account, bytes32 bitHandle);
    event EligibilityFinalized(address indexed account, bool passed);

    error ZeroAddress();
    error Reentrancy();
    error LoanActive();
    error NoActiveLoan();
    error InvalidTerm();
    error PendingFlow();
    error NoPendingRepay();
    error NoPendingDefault();
    error TooEarly();
    error Cooldown();
    error InvoiceNotOpen();
    error InvalidInvoiceAmount();
    error NoPendingMerchant();
    error NoPendingEligibility();

    modifier nonReentrant() {
        if (_lock != 1) revert Reentrancy();
        _lock = 2;
        _;
        _lock = 1;
    }

    constructor(address cusdc) {
        if (cusdc == address(0)) revert ZeroAddress();
        token = IConfidentialERC7984(cusdc);
        _totalLiquidity = FHE.asEuint64(0);
        _totalOutstanding = FHE.asEuint64(0);
        FHE.allowThis(_totalLiquidity);
        FHE.allowThis(_totalOutstanding);
    }

    function openAccount() external nonReentrant {
        _ensureAccount(msg.sender);
    }

    function deposit(externalEuint64 encryptedAmount, bytes calldata inputProof) external nonReentrant {
        Account storage a = _accounts[msg.sender];
        _ensureAccount(msg.sender);
        euint64 request = FHE.fromExternal(encryptedAmount, inputProof);
        euint64 received = _pull(msg.sender, request);
        a.deposit = FHE.add(a.deposit, received);
        _totalLiquidity = FHE.add(_totalLiquidity, received);
        FHE.allowThis(a.deposit);
        FHE.allow(a.deposit, msg.sender);
        FHE.allowThis(_totalLiquidity);
        _counters.totalDeposits += 1;
        _pushActivity(msg.sender, 1);
        emit Deposited(msg.sender);
    }

    function withdraw(externalEuint64 encryptedAmount, bytes calldata inputProof) external nonReentrant {
        Account storage a = _accounts[msg.sender];
        _ensureAccount(msg.sender);
        euint64 request = FHE.fromExternal(encryptedAmount, inputProof);
        euint64 amt = FHE.min(FHE.min(request, a.deposit), _totalLiquidity);
        a.deposit = FHE.sub(a.deposit, amt);
        _totalLiquidity = FHE.sub(_totalLiquidity, amt);
        a.lastWithdrawn = amt;
        FHE.allowThis(a.deposit);
        FHE.allow(a.deposit, msg.sender);
        FHE.allowThis(a.lastWithdrawn);
        FHE.allow(a.lastWithdrawn, msg.sender);
        FHE.allowThis(_totalLiquidity);
        _push(msg.sender, amt);
        _counters.totalWithdrawals += 1;
        _pushActivity(msg.sender, 2);
        emit Withdrawn(msg.sender, amt);
    }

    function draw(
        externalEuint64 encryptedAmount,
        bytes calldata inputProof,
        uint64 termSeconds
    ) external nonReentrant {
        Account storage a = _accounts[msg.sender];
        _ensureAccount(msg.sender);
        if (a.loanActive) revert LoanActive();
        if (block.timestamp < a.nextDrawAt) revert Cooldown();
        if (termSeconds < MIN_TERM || termSeconds > MAX_TERM) revert InvalidTerm();
        euint64 request = FHE.fromExternal(encryptedAmount, inputProof);
        euint64 approved = FHE.min(FHE.min(request, a.creditLimit), _totalLiquidity);
        euint64 fee = _fee(approved, a.score);
        euint64 debt = FHE.add(approved, fee);
        a.principal = approved;
        a.debt = debt;
        _totalLiquidity = FHE.sub(_totalLiquidity, approved);
        _totalOutstanding = FHE.add(_totalOutstanding, debt);
        a.loanActive = true;
        a.dueDate = uint64(block.timestamp) + termSeconds;
        a.drawTime = uint64(block.timestamp);
        a.repayPending = false;
        a.defaultPending = false;
        FHE.allowThis(a.principal);
        FHE.allow(a.principal, msg.sender);
        FHE.allowThis(a.debt);
        FHE.allow(a.debt, msg.sender);
        FHE.allowThis(_totalLiquidity);
        FHE.allowThis(_totalOutstanding);
        _push(msg.sender, approved);
        _counters.totalLoans += 1;
        _pushActivity(msg.sender, 3);
        emit LoanOpened(msg.sender, a.dueDate, termSeconds);
    }

    function repay(externalEuint64 encryptedAmount, bytes calldata inputProof) external nonReentrant {
        Account storage a = _accounts[msg.sender];
        _ensureAccount(msg.sender);
        if (!a.loanActive) revert NoActiveLoan();
        if (a.repayPending || a.defaultPending || a.merchantPending) revert PendingFlow();
        euint64 request = FHE.fromExternal(encryptedAmount, inputProof);
        euint64 received = _pull(msg.sender, request);
        euint64 paid = FHE.min(received, a.debt);
        euint64 refund = FHE.sub(received, paid);
        euint64 debtNew = FHE.sub(a.debt, paid);
        a.debt = debtNew;
        _totalOutstanding = FHE.sub(_totalOutstanding, FHE.min(paid, _totalOutstanding));
        _totalLiquidity = FHE.add(_totalLiquidity, paid);
        FHE.allowThis(a.debt);
        FHE.allow(a.debt, msg.sender);
        FHE.allowThis(_totalOutstanding);
        FHE.allowThis(_totalLiquidity);
        FHE.allow(refund, msg.sender);
        _push(msg.sender, refund);
        ebool closed = FHE.eq(debtNew, FHE.asEuint64(0));
        FHE.allowThis(closed);
        FHE.makePubliclyDecryptable(closed);
        a.pendingClosedBit = closed;
        a.repayPending = true;
        a.repaySubmittedAt = uint64(block.timestamp);
        emit RepayCheckRequested(msg.sender, FHE.toBytes32(closed));
    }

    function finalizeRepay(
        address account,
        bytes calldata abiEncodedCleartexts,
        bytes calldata decryptionProof
    ) external nonReentrant {
        Account storage a = _accounts[account];
        if (!a.opened || !a.loanActive || !a.repayPending) revert NoPendingRepay();
        bytes32[] memory handles = new bytes32[](1);
        handles[0] = FHE.toBytes32(a.pendingClosedBit);
        FHE.checkSignatures(handles, abiEncodedCleartexts, decryptionProof);
        bool closed = abi.decode(abiEncodedCleartexts, (bool));
        a.repayPending = false;
        if (closed) {
            euint64 principalBefore = a.principal;
            a.loanActive = false;
            a.principal = FHE.asEuint64(0);
            a.nextDrawAt = uint64(block.timestamp) + DRAW_COOLDOWN;
            if (a.repaySubmittedAt <= a.dueDate) {
                // Weighted points: principal scales the reward (10 cUSDC -> 10 pts,
                // 100+ cUSDC -> full SCORE_PER_REPAY), so tiny-loan farming earns ~nothing.
                euint64 capped = FHE.min(principalBefore, FHE.asEuint64(POINTS_CAP_PRINCIPAL));
                euint64 pts64 = FHE.div(
                    FHE.mul(capped, uint64(SCORE_PER_REPAY)),
                    uint64(POINTS_CAP_PRINCIPAL)
                );
                ebool bigEnough = FHE.ge(principalBefore, FHE.asEuint64(MIN_SCORE_PRINCIPAL));
                euint32 earned = FHE.select(bigEnough, FHE.asEuint32(pts64), FHE.asEuint32(0));
                a.score = FHE.add(a.score, earned);
                a.creditLimit = _limitFor(a.score, a.defaultCount);
                FHE.allow(a.creditLimit, account);
            }
            FHE.allowThis(a.principal);
            FHE.allow(a.principal, account);
            FHE.allowThis(a.score);
            FHE.allow(a.score, account);
            a.repaidCount += 1;
            _counters.totalRepaid += 1;
            _pushActivity(account, 4);
            emit LoanRepaid(account);
        } else {
            _pushActivity(account, 5);
            emit RepayPartialFinalized(account);
        }
    }

    function requestDefault(address account) external nonReentrant {
        Account storage a = _accounts[account];
        if (!a.opened || !a.loanActive) revert NoActiveLoan();
        if (a.repayPending || a.defaultPending || a.merchantPending) revert PendingFlow();
        if (block.timestamp <= uint256(a.dueDate) + GRACE) revert TooEarly();
        ebool isDefault = FHE.gt(a.debt, FHE.asEuint64(0));
        FHE.allowThis(isDefault);
        FHE.makePubliclyDecryptable(isDefault);
        a.pendingDefaultBit = isDefault;
        a.defaultPending = true;
        _pushActivity(account, 6);
        emit DefaultCheckRequested(account, FHE.toBytes32(isDefault));
    }

    function finalizeDefault(
        address account,
        bytes calldata abiEncodedCleartexts,
        bytes calldata decryptionProof
    ) external nonReentrant {
        Account storage a = _accounts[account];
        if (!a.opened || !a.loanActive || !a.defaultPending) revert NoPendingDefault();
        if (block.timestamp <= uint256(a.dueDate) + GRACE) revert TooEarly();
        bytes32[] memory handles = new bytes32[](1);
        handles[0] = FHE.toBytes32(a.pendingDefaultBit);
        FHE.checkSignatures(handles, abiEncodedCleartexts, decryptionProof);
        bool defaulted = abi.decode(abiEncodedCleartexts, (bool));
        a.defaultPending = false;
        if (defaulted) {
            euint64 writtenOff = a.debt;
            _totalOutstanding = FHE.sub(_totalOutstanding, FHE.min(writtenOff, _totalOutstanding));
            FHE.allowThis(_totalOutstanding);
            euint64 z64 = FHE.asEuint64(0);
            a.debt = z64;
            a.principal = z64;
            a.score = FHE.asEuint32(0);
            a.creditLimit = FHE.asEuint64(REDUCED_STARTER_LIMIT);
            a.loanActive = false;
            a.nextDrawAt = uint64(block.timestamp) + DRAW_COOLDOWN;
            a.defaultCount += 1;
            _counters.totalDefaults += 1;
            FHE.allowThis(a.debt);
            FHE.allow(a.debt, account);
            FHE.allowThis(a.principal);
            FHE.allow(a.principal, account);
            FHE.allowThis(a.score);
            FHE.allow(a.score, account);
            FHE.allowThis(a.creditLimit);
            FHE.allow(a.creditLimit, account);
            _pushActivity(account, 8);
            emit LoanDefaulted(account);
        } else {
            euint64 z64 = FHE.asEuint64(0);
            a.debt = z64;
            a.principal = z64;
            a.loanActive = false;
            FHE.allowThis(a.debt);
            FHE.allow(a.debt, account);
            FHE.allowThis(a.principal);
            FHE.allow(a.principal, account);
            _pushActivity(account, 7);
            emit DefaultCheckCleared(account);
        }
    }

    /// @notice A merchant opens a demo invoice (price + minimum score are the merchant's public terms).
    function createInvoice(
        uint64 amount,
        uint32 requiredScore
    ) external nonReentrant returns (uint64 invoiceId) {
        if (amount == 0 || amount > FACTORY_MAX_INVOICE) revert InvalidInvoiceAmount();
        invoiceId = ++_invoiceCount;
        Invoice storage inv = _invoices[invoiceId];
        inv.merchant = msg.sender;
        inv.amount = amount;
        inv.requiredScore = requiredScore;
        inv.status = 0;
        inv.createdAt = uint64(block.timestamp);
        emit InvoiceCreated(invoiceId, msg.sender, amount, requiredScore);
    }

    /// @notice Borrower pays an invoice from their encrypted credit line. The contract evaluates
    /// eligibility on ciphertext (score >= requiredScore, limit >= amount+fee, liquidity >= amount),
    /// pays the merchant the approved amount (silent zero if ineligible), and records the debt.
    /// Exactly one public bit leaves ciphertext: `eligible`, via FHE.makePubliclyDecryptable.
    function payInvoice(uint64 invoiceId) external nonReentrant {
        Account storage a = _accounts[msg.sender];
        _ensureAccount(msg.sender);
        Invoice storage inv = _invoices[invoiceId];
        if (inv.merchant == address(0) || inv.status != 0) revert InvoiceNotOpen();
        if (a.loanActive) revert LoanActive();
        if (a.repayPending || a.defaultPending || a.merchantPending) revert PendingFlow();
        if (block.timestamp < a.nextDrawAt) revert Cooldown();

        euint64 amt = FHE.asEuint64(inv.amount);
        euint64 fee = _fee(amt, a.score);
        euint64 totalDue = FHE.add(amt, fee);
        ebool enoughLimit = FHE.ge(a.creditLimit, totalDue);
        ebool enoughScore = FHE.ge(a.score, FHE.asEuint32(inv.requiredScore));
        ebool liquid = FHE.ge(_totalLiquidity, amt);
        ebool eligible = FHE.and(FHE.and(enoughLimit, enoughScore), liquid);

        euint64 approved = FHE.select(eligible, amt, FHE.asEuint64(0));
        euint64 approvedFee = FHE.select(eligible, fee, FHE.asEuint64(0));
        euint64 debt = FHE.add(approved, approvedFee);

        a.principal = approved;
        a.debt = debt;
        a.loanActive = true;
        a.dueDate = uint64(block.timestamp) + MAX_TERM;
        a.drawTime = uint64(block.timestamp);
        a.repayPending = false;
        a.defaultPending = false;
        a.merchantPending = true;
        a.pendingInvoiceId = invoiceId;
        a.pendingMerchantBit = eligible;

        inv.borrower = msg.sender;
        inv.status = 3;
        inv.bitHandle = FHE.toBytes32(eligible);

        FHE.allowThis(eligible);
        FHE.allowThis(approved);
        FHE.allow(approved, msg.sender);
        FHE.allowThis(debt);
        FHE.allow(debt, msg.sender);

        _totalLiquidity = FHE.sub(_totalLiquidity, approved);
        _totalOutstanding = FHE.add(_totalOutstanding, debt);
        FHE.allowThis(_totalLiquidity);
        FHE.allowThis(_totalOutstanding);

        _push(inv.merchant, approved);
        _counters.totalLoans += 1;
        _pushActivity(msg.sender, 3);
        FHE.makePubliclyDecryptable(eligible);
        emit MerchantCheckRequested(invoiceId, msg.sender, inv.bitHandle);
    }

    /// @notice Permissionless: settles a merchant invoice with the KMS-signed eligibility bit.
    function finalizeMerchantPayment(
        uint64 invoiceId,
        bytes calldata abiEncodedCleartexts,
        bytes calldata decryptionProof
    ) external nonReentrant {
        Invoice storage inv = _invoices[invoiceId];
        if (inv.status != 3) revert NoPendingMerchant();
        Account storage a = _accounts[inv.borrower];
        if (!a.merchantPending || a.pendingInvoiceId != invoiceId) revert NoPendingMerchant();
        bytes32[] memory handles = new bytes32[](1);
        handles[0] = inv.bitHandle;
        FHE.checkSignatures(handles, abiEncodedCleartexts, decryptionProof);
        bool eligible = abi.decode(abiEncodedCleartexts, (bool));
        a.merchantPending = false;
        inv.settledAt = uint64(block.timestamp);
        if (eligible) {
            inv.status = 1;
            _pushActivity(inv.borrower, 9);
            emit MerchantPaid(invoiceId, inv.borrower);
        } else {
            inv.status = 2;
            if (a.loanActive) {
                euint64 z64 = FHE.asEuint64(0);
                a.loanActive = false;
                a.principal = z64;
                a.debt = z64;
                FHE.allowThis(a.principal);
                FHE.allow(a.principal, inv.borrower);
                FHE.allowThis(a.debt);
                FHE.allow(a.debt, inv.borrower);
            }
            _pushActivity(inv.borrower, 10);
            emit MerchantFailed(invoiceId, inv.borrower);
        }
    }

    /// @notice Passport primitive: the borrower themselves requests an eligibility verdict
    /// (score >= minScore AND limit >= minLimit) evaluated on ciphertext. Only the one
    /// publicly-decryptable bit leaves ciphertext, and only at the borrower's initiation —
    /// third parties cannot probe another borrower's file.
    function requestEligibility(uint32 minScore, uint64 minLimit) external nonReentrant {
        Account storage a = _accounts[msg.sender];
        _ensureAccount(msg.sender);
        if (a.eligibilityPending) revert PendingFlow();
        ebool passed = FHE.and(
            FHE.ge(a.score, FHE.asEuint32(minScore)),
            FHE.ge(a.creditLimit, FHE.asEuint64(minLimit))
        );
        FHE.allowThis(passed);
        FHE.makePubliclyDecryptable(passed);
        a.pendingEligibilityBit = passed;
        a.eligibilityPending = true;
        emit EligibilityRequested(msg.sender, FHE.toBytes32(passed));
    }

    /// @notice Permissionless: records the KMS-signed eligibility verdict on the borrower's file.
    function finalizeEligibility(
        address account,
        bytes calldata abiEncodedCleartexts,
        bytes calldata decryptionProof
    ) external nonReentrant {
        Account storage a = _accounts[account];
        if (!a.opened || !a.eligibilityPending) revert NoPendingEligibility();
        bytes32[] memory handles = new bytes32[](1);
        handles[0] = FHE.toBytes32(a.pendingEligibilityBit);
        FHE.checkSignatures(handles, abiEncodedCleartexts, decryptionProof);
        bool passed = abi.decode(abiEncodedCleartexts, (bool));
        a.eligibilityPending = false;
        a.lastEligibilityPassed = passed;
        a.lastEligibilityAt = uint64(block.timestamp);
        a.eligibilityChecks += 1;
        _pushActivity(account, 11);
        emit EligibilityFinalized(account, passed);
    }

    function getInvoice(uint64 invoiceId) external view returns (InvoiceView memory v) {
        Invoice storage inv = _invoices[invoiceId];
        v.merchant = inv.merchant;
        v.borrower = inv.borrower;
        v.amount = inv.amount;
        v.requiredScore = inv.requiredScore;
        v.status = inv.status;
        v.bitHandle = inv.bitHandle;
        v.createdAt = inv.createdAt;
        v.settledAt = inv.settledAt;
    }

    function getInvoiceCount() external view returns (uint64) {
        return _invoiceCount;
    }

    function getAccount(address user) external view returns (AccountView memory v) {
        Account storage a = _accounts[user];
        v.opened = a.opened;
        v.repaidCount = a.repaidCount;
        v.defaultCount = a.defaultCount;
        v.loanActive = a.loanActive;
        v.repayPending = a.repayPending;
        v.defaultPending = a.defaultPending;
        v.dueDate = a.dueDate;
        v.drawTime = a.drawTime;
        v.repaySubmittedAt = a.repaySubmittedAt;
        v.score = FHE.toBytes32(a.score);
        v.creditLimit = FHE.toBytes32(a.creditLimit);
        v.deposit = FHE.toBytes32(a.deposit);
        v.debt = FHE.toBytes32(a.debt);
        v.principal = FHE.toBytes32(a.principal);
        v.lastWithdrawn = FHE.toBytes32(a.lastWithdrawn);
        v.pendingClosedBit = a.repayPending ? FHE.toBytes32(a.pendingClosedBit) : bytes32(0);
        v.pendingDefaultBit = a.defaultPending ? FHE.toBytes32(a.pendingDefaultBit) : bytes32(0);
        v.merchantPending = a.merchantPending;
        v.eligibilityPending = a.eligibilityPending;
        v.nextDrawAt = a.nextDrawAt;
        v.pendingInvoiceId = a.pendingInvoiceId;
        v.lastEligibilityPassed = a.lastEligibilityPassed;
        v.lastEligibilityAt = a.lastEligibilityAt;
        v.eligibilityChecks = a.eligibilityChecks;
        v.pendingMerchantBit = a.merchantPending ? FHE.toBytes32(a.pendingMerchantBit) : bytes32(0);
        v.pendingEligibilityBit = a.eligibilityPending
            ? FHE.toBytes32(a.pendingEligibilityBit)
            : bytes32(0);
    }

    function getPoolCounters() external view returns (PoolCounters memory) {
        return _counters;
    }

    function getRecentActivity() external view returns (Activity[] memory out) {
        uint64 cap = uint64(ACTIVITY_CAP);
        uint64 n = _activityCount < cap ? _activityCount : cap;
        out = new Activity[](n);
        for (uint64 i = 0; i < n; i++) {
            uint64 src = (_activityCount - 1 - i) % cap;
            out[i] = _activity[src];
        }
    }

    /// @dev Flat fee via plaintext scalars only (no ciphertext/ciphertext division in FHEVM 0.14.9).
    /// Standard 1%; established borrowers (score >= TIER1_SCORE) pay the encrypted-preferred 0.75% —
    /// the rate is selected on ciphertext, so observers cannot tell which rate a loan used.
    function _fee(euint64 amount, euint32 score) internal returns (euint64 fee) {
        euint64 std = FHE.div(FHE.mul(amount, uint64(FEE_BPS)), uint64(BPS));
        euint64 pref = FHE.div(FHE.mul(amount, uint64(PREFERRED_FEE_BPS)), uint64(BPS));
        fee = FHE.select(FHE.ge(score, FHE.asEuint32(TIER1_SCORE)), pref, std);
        FHE.allowThis(std);
        FHE.allowThis(pref);
        FHE.allowThis(fee);
    }

    function _limitFor(euint32 score, uint32 defaultCount) internal returns (euint64 lim) {
        lim = FHE.asEuint64(defaultCount == 0 ? STARTER_LIMIT : REDUCED_STARTER_LIMIT);
        lim = FHE.select(FHE.ge(score, FHE.asEuint32(TIER1_SCORE)), FHE.asEuint64(TIER1_LIMIT), lim);
        lim = FHE.select(FHE.ge(score, FHE.asEuint32(TIER2_SCORE)), FHE.asEuint64(TIER2_LIMIT), lim);
        lim = FHE.select(FHE.ge(score, FHE.asEuint32(TIER3_SCORE)), FHE.asEuint64(TIER3_LIMIT), lim);
        FHE.allowThis(lim);
    }

    function _ensureAccount(address user) internal {
        Account storage a = _accounts[user];
        if (a.opened) return;
        a.opened = true;
        a.score = FHE.asEuint32(0);
        a.creditLimit = FHE.asEuint64(STARTER_LIMIT);
        a.deposit = FHE.asEuint64(0);
        a.debt = FHE.asEuint64(0);
        a.principal = FHE.asEuint64(0);
        a.lastWithdrawn = FHE.asEuint64(0);
        FHE.allowThis(a.score);
        FHE.allowThis(a.creditLimit);
        FHE.allowThis(a.deposit);
        FHE.allowThis(a.debt);
        FHE.allowThis(a.principal);
        FHE.allowThis(a.lastWithdrawn);
        FHE.allow(a.score, user);
        FHE.allow(a.creditLimit, user);
        FHE.allow(a.deposit, user);
        FHE.allow(a.debt, user);
        FHE.allow(a.principal, user);
        FHE.allow(a.lastWithdrawn, user);
        emit AccountOpened(user);
    }

    function _pull(address from, euint64 amount) internal returns (euint64 received) {
        FHE.allowTransient(amount, address(token));
        received = token.confidentialTransferFrom(from, address(this), FHE.toExternal(amount), "");
        FHE.allowThis(received);
    }

    function _push(address to, euint64 amount) internal {
        FHE.allowTransient(amount, address(token));
        token.confidentialTransfer(to, FHE.toExternal(amount), "");
    }

    function _pushActivity(address account, uint8 kind) internal {
        uint64 slot = _activityCount % uint64(ACTIVITY_CAP);
        _activity[slot] = Activity({account: account, kind: kind, timestamp: uint64(block.timestamp)});
        _activityCount += 1;
    }
}
