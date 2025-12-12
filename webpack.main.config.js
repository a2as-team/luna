const rules = require("./webpack.rules");

module.exports = {
    /**
     * This is the main entry point for your application, it's the first file
     * that runs in the main process.
     */
    entry: "./src/main/main.js",
    // Put your normal webpack config below here
    module: {
        rules: [
            {
                // The asset relocator loader generates a "fake" .node file (really CJS)
                // under `native_modules`, so we must match that folder explicitly.
                test: /native_modules\/.*\.node$/,
                use: "node-loader",
            },
            {
                test: /\.(m?js|node)$/,
                parser: { amd: false },
                use: {
                    loader: "@vercel/webpack-asset-relocator-loader",
                    options: {
                        outputAssetBase: "native_modules",
                    },
                },
            },
            ...rules,
        ],
    },
    resolve: {
        extensions: [".js", ".ts", ".jsx", ".tsx", ".css", ".json"],
    },
    externals: {
        supergateway: "commonjs supergateway",
        keytar: "commonjs keytar",
        "@nut-tree-fork/nut-js": "commonjs @nut-tree-fork/nut-js",
    },
};
