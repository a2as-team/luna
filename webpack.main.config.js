const CopyWebpackPlugin = require("copy-webpack-plugin");

module.exports = {
    /**
     * This is the main entry point for your application, it's the first file
     * that runs in the main process.
     */
    entry: "./src/main/main.js",
    // Put your normal webpack config below here
    module: {
        rules: require("./webpack.rules"),
    },
    plugins: [
        new CopyWebpackPlugin({
            patterns: [
                {
                    // Copy MCP server executables and configuration files
                    from: "assets/servers/",
                    to: "assets/servers/",
                    filter: (resourcePath) => {
                        // Include executables, JSON configs, and other static files
                        // Exclude Python source files, venv, and __pycache__
                        return (
                            resourcePath.endsWith(".exe") ||
                            resourcePath.endsWith(".json") ||
                            resourcePath.endsWith(".dll") ||
                            (!resourcePath.includes("__pycache__") &&
                                !resourcePath.includes(".venv") &&
                                !resourcePath.endsWith(".py") &&
                                !resourcePath.endsWith(".pyc") &&
                                !resourcePath.endsWith("requirements.txt"))
                        );
                    },
                },
                {
                    // Copy tray and other static images
                    from: "assets/images/",
                    to: "assets/images/",
                },
                {
                    from: ".env",
                    to: ".env",
                    noErrorOnMissing: true,
                },
            ],
        }),
    ],
    externals: {
        "@ffmpeg-installer/ffmpeg": "commonjs @ffmpeg-installer/ffmpeg",
        "fluent-ffmpeg": "commonjs fluent-ffmpeg",
        keytar: "commonjs keytar",
        "@nut-tree-fork/nut-js": "commonjs @nut-tree-fork/nut-js",
        "@nut-tree-fork/libnut": "commonjs @nut-tree-fork/libnut",
        "@nut-tree-fork/libnut-win32": "commonjs @nut-tree-fork/libnut-win32",
        "@nut-tree-fork/libnut-linux": "commonjs @nut-tree-fork/libnut-linux",
        "@nut-tree-fork/libnut-darwin": "commonjs @nut-tree-fork/libnut-darwin",
        bindings: "commonjs bindings",
        supergateway: "commonjs supergateway",
        "supergateway/dist/index.js": "commonjs supergateway/dist/index.js",
        "@modelcontextprotocol/server-filesystem":
            "commonjs @modelcontextprotocol/server-filesystem",
    },
    resolve: {
        extensions: [".js", ".ts", ".jsx", ".tsx", ".css", ".json"],
    },
};
