// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {FHE, ebool, euint32, euint64, externalEuint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaBscConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {CreditRules} from "./lib/CreditRules.sol";
import {IConfidentialERC7984} from "./interfaces/IConfidentialERC7984.sol";

contract VeillinePool is ZamaBscConfig, CreditRules {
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

    error ZeroAddress();
    error Reentrancy();
    error LoanActive();
    error NoActiveLoan();
    error InvalidTerm();
    error PendingFlow();
    error NoPendingRepay();
    error NoPendingDefault();
    error TooEarly();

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
