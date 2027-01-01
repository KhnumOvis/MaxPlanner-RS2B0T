# Skip timing probe · Historical reference

Keep [measure-skip.mjs](measure-skip.mjs) with the original implementation notes. It generates a modified copy of the phase01 test harness. It is not a release test or evidence of live client latency. Static inspection only. The generator and its output were not run for this review.

- It searches for a literal summary statement present in tests/phase01.mjs at line 835 of 31fc1b4. If the marker disappears, the negative index inserts text near the end of the file without reporting the mismatch.
- It writes tests/zz-measure.mjs relative to the current directory and can overwrite an existing file. The generated harness retains other scenarios. Without a focused filter it can run unrelated cases.
- Missing or invalid PER can invalidate simulated time. RUNS and PER need finite positive bounds. The movement stub and synthetic clock cannot establish real client timing.
- Locked skips, absent presses and exceptions can leave incomplete samples. The probe logs failures without reliably returning a failure to the harness. A successful test summary does not guarantee any valid observations.

If future use is approved, work in a fresh isolated copy, verify a unique insertion point, refuse output collisions, restrict execution to the intended case, validate inputs and fail on incomplete samples. Keep real elapsed time separate from simulated time. No quest or live testing is authorized by this note.
