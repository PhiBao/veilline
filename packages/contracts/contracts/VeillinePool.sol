// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {ZamaBscConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {IConfidentialERC7984} from "./interfaces/IConfidentialERC7984.sol";

contract VeillinePool is ZamaBscConfig {
    IConfidentialERC7984 public immutable token;

    error ZeroAddress();

    constructor(address cusdc) {
        if (cusdc == address(0)) revert ZeroAddress();
        token = IConfidentialERC7984(cusdc);
    }
}
