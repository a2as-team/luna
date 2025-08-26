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
                    from: "src/main/services/agent/",
                    to: "agent/",
                    filter: (resourcePath) => {
                        // Only copy Python files and __pycache__ directories
                        return (
                            resourcePath.endsWith(".py") ||
                            resourcePath.includes("__pycache__")
                        );
                    },
                },
                {
                    // Copy the Python executable if it exists
                    from: "src/main/services/agent/dist/luna-streaming-server.exe",
                    to: "luna-streaming-server.exe",
                    noErrorOnMissing: true,
                },
                {
                    from: "requirements.txt",
                    to: "requirements.txt",
                },
                {
                    from: ".env",
                    to: ".env",
                    noErrorOnMissing: true,
                },
                {
                    from: ".env.luna",
                    to: ".env.luna",
                    noErrorOnMissing: true,
                },
                {
                    from: ".env.analyzer",
                    to: ".env.analyzer",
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
        "electron-click-drag-plugin": "commonjs electron-click-drag-plugin",
        bindings: "commonjs bindings",
    },
    resolve: {
        extensions: [".js", ".ts", ".jsx", ".tsx", ".css", ".json"],
    },
};
