// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {FHE, ebool, euint64, externalEuint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaBscConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {IConfidentialERC7984} from "../interfaces/IConfidentialERC7984.sol";

/// @title SpikeVault (T02 only — not the production pool)
/// @notice Minimal lifecycle probe on BSC testnet: encrypted input, FHE ops,
///         user decryption inputs, cUSDCMock operator pull/push (incl. silent
///         zero), and one KMS public-decrypted ebool via checkSignatures.
contract SpikeVault is ZamaBscConfig {
    IConfidentialERC7984 public immutable token;

    euint64 private _value;
    euint64 private _sum;
    euint64 private _fee;
    euint64 private _min;
    euint64 private _sel;
    ebool private _ge;
    euint64 private _received;

    bool public bitRequested;
    bool public bitFinalized;
    bool public bitResult;

    event Stored(address indexed user);
    event Computed(address indexed user);
    event Deposited(address indexed user);
    event Withdrawn(address indexed to);
    event BitRequested(bytes32 indexed handle);
    event BitFinalized(bool result);

    error ZeroAddress();
    error BitAlreadyFinalized();

    constructor(address cusdc) {
        if (cusdc == address(0)) revert ZeroAddress();
        token = IConfidentialERC7984(cusdc);
        _value = FHE.asEuint64(0);
        _sum = FHE.asEuint64(0);
        _fee = FHE.asEuint64(0);
        _min = FHE.asEuint64(0);
        _sel = FHE.asEuint64(0);
        _ge = FHE.asEbool(false);
        _received = FHE.asEuint64(0);
        FHE.allowThis(_value);
        FHE.allowThis(_sum);
        FHE.allowThis(_fee);
        FHE.allowThis(_min);
        FHE.allowThis(_sel);
        FHE.allowThis(_ge);
        FHE.allowThis(_received);
    }

    function store(externalEuint64 encryptedAmount, bytes calldata inputProof) external {
        _value = FHE.fromExternal(encryptedAmount, inputProof);
        FHE.allowThis(_value);
        FHE.allow(_value, msg.sender);
        emit Stored(msg.sender);
    }

    function compute() external {
        _sum = FHE.add(_value, FHE.asEuint64(7));
        _fee = FHE.div(FHE.mul(_value, uint64(100)), uint64(10000));
        _min = FHE.min(_value, FHE.asEuint64(50));
        _ge = FHE.ge(_value, FHE.asEuint64(100));
        _sel = FHE.select(_ge, _value, FHE.asEuint64(0));
        FHE.allowThis(_sum);
        FHE.allowThis(_fee);
        FHE.allowThis(_min);
        FHE.allowThis(_ge);
        FHE.allowThis(_sel);
        FHE.allow(_sum, msg.sender);
        FHE.allow(_fee, msg.sender);
        FHE.allow(_min, msg.sender);
        FHE.allow(_ge, msg.sender);
        FHE.allow(_sel, msg.sender);
        emit Computed(msg.sender);
    }

    function getValue() external view returns (euint64) {
        return _value;
    }

    function getSum() external view returns (euint64) {
        return _sum;
    }

    function getFee() external view returns (euint64) {
        return _fee;
    }

    function getMin() external view returns (euint64) {
        return _min;
    }

    function getSel() external view returns (euint64) {
        return _sel;
    }

    function getGe() external view returns (ebool) {
        return _ge;
    }

    function getReceived() external view returns (euint64) {
        return _received;
    }

    function requestBit() external {
        FHE.makePubliclyDecryptable(_ge);
        bitRequested = true;
        emit BitRequested(FHE.toBytes32(_ge));
    }

    function finalizeBit(bytes calldata abiEncodedCleartexts, bytes calldata decryptionProof) external {
        if (bitFinalized) revert BitAlreadyFinalized();
        bytes32[] memory handles = new bytes32[](1);
        handles[0] = FHE.toBytes32(_ge);
        FHE.checkSignatures(handles, abiEncodedCleartexts, decryptionProof);
        bitResult = abi.decode(abiEncodedCleartexts, (bool));
        bitFinalized = true;
        emit BitFinalized(bitResult);
    }

    function deposit(externalEuint64 encryptedAmount, bytes calldata inputProof) external {
        euint64 request = FHE.fromExternal(encryptedAmount, inputProof);
        FHE.allowTransient(request, address(token));
        _received = token.confidentialTransferFrom(
            msg.sender,
            address(this),
            FHE.toExternal(request),
            ""
        );
        FHE.allowThis(_received);
        FHE.allow(_received, msg.sender);
        emit Deposited(msg.sender);
    }

    function withdrawAll(address to) external {
        FHE.allowTransient(_received, address(token));
        token.confidentialTransfer(to, FHE.toExternal(_received), "");
        emit Withdrawn(to);
    }
}
