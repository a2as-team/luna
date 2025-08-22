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
                    from: "src/main/services/*.py",
                    to: "[name][ext]",
                },
                {
                    from: "src/main/services/agent/*.py",
                    to: "agent/[name][ext]",
                },
                {
                    from: "src/main/services/agent/tools/**/*.py",
                    to: "agent/tools/[name][ext]",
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
    },
    resolve: {
        extensions: [".js", ".ts", ".jsx", ".tsx", ".css", ".json"],
    },
};
