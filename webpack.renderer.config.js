const dotenv = require("dotenv");
const webpack = require("webpack");
const rules = require("./webpack.rules");
const path = require("path");

const { parsed: envConfig = {} } = dotenv.config();

module.exports = {
    // Put your normal webpack config below here
    module: {
        rules,
    },
    resolve: {
        extensions: [".tsx", ".ts", ".js", ".jsx"],
        modules: [path.resolve(__dirname, "node_modules"), "node_modules"],
    },
    plugins: [
        new webpack.EnvironmentPlugin(envConfig),
    ],
};
