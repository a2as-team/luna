// Test the cleanErrorMessage function
function testErrorCleaning() {
    const testCases = [
        {
            input: "Error invoking remote method 'auth:register': Error: Please fix the following issues:\n• Username must be between 3 and 50 characters\n• Password must be at least 8 characters long",
            expected:
                "Please fix the following issues:\n• Username must be between 3 and 50 characters\n• Password must be at least 8 characters long",
        },
        {
            input: "Error invoking remote method 'auth:login': Error: Invalid username or password",
            expected: "Invalid username or password",
        },
        {
            input: "Network error occurred",
            expected: "Network error occurred",
        },
    ];

    // Simulate the cleanErrorMessage function
    function cleanErrorMessage(errorMessage) {
        const cleanMessage = errorMessage.replace(
            /^Error invoking remote method '[^']*':\s*Error:\s*/,
            ""
        );
        return cleanMessage || errorMessage;
    }

    console.log("Testing error message cleaning...\n");

    testCases.forEach((testCase, index) => {
        const result = cleanErrorMessage(testCase.input);
        const passed = result === testCase.expected;

        console.log(`Test ${index + 1}: ${passed ? "✓ PASSED" : "✗ FAILED"}`);
        console.log(`Input: "${testCase.input}"`);
        console.log(`Expected: "${testCase.expected}"`);
        console.log(`Result: "${result}"`);
        console.log();
    });
}

testErrorCleaning();
