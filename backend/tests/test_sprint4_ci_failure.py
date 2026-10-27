def test_sprint4_ci_failure_detection():
    """
    Controlled negative test for SOC 2 CC8.1.

    This test intentionally fails to verify that
    GitHub Actions detects unsuccessful test execution.
    """

    assert False, "Expected failure: SOC 2 CC8.1 CI enforcement test"
