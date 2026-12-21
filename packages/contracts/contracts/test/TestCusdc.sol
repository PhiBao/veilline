// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {FHE, euint64, externalEuint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaBscConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

/// @title TestCusdc (TEST ONLY — local Hardhat cleartext stack)
/// @notice Minimal ERC-7984-shaped token mirroring cUSDCMock semantics needed
///         by VeillinePool tests: encrypted balances, operator approvals,
///         branchless silent-zero transfers, actual-transferred handles.
///         Never deployed to BSC testnet; production uses official cUSDCMock.
contract TestCusdc is ZamaBscConfig {
    mapping(address holder => euint64) private _balances;
    mapping(address holder => mapping(address spender => uint48)) private _operators;
    euint64 private _totalSupply;

    event OperatorSet(address indexed holder, address indexed operator, uint48 until);

    error InvalidReceiver(address receiver);
    error InvalidSender(address sender);
    error UnauthorizedSpender(address holder, address spender);

    constructor() {
        _totalSupply = FHE.asEuint64(0);
        FHE.allowThis(_totalSupply);
    }

    function name() external pure returns (string memory) {
        return "Test Confidential USDC";
    }

    function symbol() external pure returns (string memory) {
        return "tCUSDC";
    }

    function decimals() external pure returns (uint8) {
        return 6;
    }

    function confidentialTotalSupply() external view returns (euint64) {
        return _totalSupply;
    }

    function confidentialBalanceOf(address account) external view returns (euint64) {
        return _balances[account];
    }

    function isOperator(address holder, address spender) public view returns (bool) {
        return holder == spender || block.timestamp <= _operators[holder][spender];
    }

    function setOperator(address operator, uint48 until) external {
        _operators[msg.sender][operator] = until;
        emit OperatorSet(msg.sender, operator, until);
    }

    /// @notice Test faucet: mint cleartext amount, credit encrypted balance.
    function mint(address to, uint64 amount) external {
        if (to == address(0)) revert InvalidReceiver(to);
        euint64 amt = FHE.asEuint64(amount);
        _balances[to] = FHE.add(_balances[to], amt);
        _totalSupply = FHE.add(_totalSupply, amt);
        FHE.allowThis(_balances[to]);
        FHE.allowThis(_totalSupply);
        FHE.allow(_balances[to], to);
    }

    function confidentialTransfer(
        address to,
        externalEuint64 encryptedAmount,
        bytes calldata inputProof
    ) external returns (euint64) {
        euint64 amount = FHE.fromExternal(encryptedAmount, inputProof);
        return _transfer(msg.sender, to, amount);
    }

    function confidentialTransferFrom(
        address from,
        address to,
        externalEuint64 encryptedAmount,
        bytes calldata inputProof
    ) external returns (euint64) {
        if (!isOperator(from, msg.sender)) revert UnauthorizedSpender(from, msg.sender);
        euint64 amount = FHE.fromExternal(encryptedAmount, inputProof);
        euint64 transferred = _transfer(from, to, amount);
        FHE.allowTransient(transferred, msg.sender);
        return transferred;
    }

    function _transfer(address from, address to, euint64 amount) internal returns (euint64 transferred) {
        if (from == address(0)) revert InvalidSender(from);
        if (to == address(0)) revert InvalidReceiver(to);
        euint64 balFrom = _balances[from];
        euint64 zero = FHE.asEuint64(0);
        transferred = FHE.select(FHE.ge(balFrom, amount), amount, zero);
        _balances[from] = FHE.sub(balFrom, transferred);
        _balances[to] = FHE.add(_balances[to], transferred);
        FHE.allowThis(_balances[from]);
        FHE.allowThis(_balances[to]);
        FHE.allow(_balances[from], from);
        FHE.allow(_balances[to], to);
        FHE.allow(transferred, from);
        FHE.allow(transferred, to);
    }
}
