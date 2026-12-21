// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

/// @title CreditRules — single source of truth for veilline numeric constants.
/// @notice Mirrored in apps/web/src/config.ts; a test asserts equality.
abstract contract CreditRules {
    uint64 internal constant MIN_TERM = 60;
    uint64 internal constant MAX_TERM = 7 days;
    uint64 internal constant GRACE = 60;
    uint64 internal constant FEE_BPS = 100;
    uint64 internal constant BPS = 10_000;
    uint64 internal constant STARTER_LIMIT = 100_000_000; // 100.00 cUSDC (6 decimals)
    uint64 internal constant REDUCED_STARTER_LIMIT = 25_000_000; // 25.00 cUSDC
    uint32 internal constant TIER1_SCORE = 100;
    uint64 internal constant TIER1_LIMIT = 250_000_000; // 250.00 cUSDC
    uint32 internal constant TIER2_SCORE = 300;
    uint64 internal constant TIER2_LIMIT = 600_000_000; // 600.00 cUSDC
    uint32 internal constant TIER3_SCORE = 600;
    uint64 internal constant TIER3_LIMIT = 1_500_000_000; // 1,500.00 cUSDC
    uint32 internal constant SCORE_PER_REPAY = 100;
    uint64 internal constant MIN_SCORE_PRINCIPAL = 10_000_000; // 10.00 cUSDC
    uint256 internal constant ACTIVITY_CAP = 20;
}
