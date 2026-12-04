# Tiny Checkers — checkers engine

A tiny checkers engine (Python, 133 lines) for make.fun's "Tiny Checkers"
bounty ($250, top 10 paid). Bitboard move generation, jump chains, king
promotion, and a simple positional evaluation with alpha-beta search.

This is an *engine*, not a game with a UI: it plays games against the
make.fun harness environment, not against a human at a keyboard.

Run: `python3 main.py` with `MAKEFUN_ENV_URL` set to the harness
environment URL (provided by the bounty at runtime).
