const fs = require("fs");
const { FusesPlugin } = require("@electron-forge/plugin-fuses");
const { FuseV1Options, FuseVersion } = require("@electron/fuses");
const path = require("path");

const extraResource = [
    path.resolve(__dirname, "supergateway-patched"),
    path.resolve(__dirname, "resources", "server"),
];

const envFilePath = path.resolve(__dirname, ".env");
if (fs.existsSync(envFilePath)) {
    extraResource.push(envFilePath);
}

module.exports = {
    packagerConfig: {
        asar: {
            unpack: "{**/assets/**,**/*.{node,dll},**/keytar/**,**/@nut-tree-fork/**,**/@ffmpeg-installer/**,**/supergateway/**,**/@modelcontextprotocol/server-filesystem/**}", // Unpack assets, native modules, and supergateway CLI
        },
        // The following properties are moved from package.json's build section
        appId: "com.luna.assistant",
        productName: "Luna AI Assistant",
        extraResource,
        // Include only necessary files, exclude development files
        ignore: [
            /\.venv/,
            /\.git/,
            /\.github/,
            /src.*\.py$/,
            /__pycache__/,
            /\.pyc$/,
            /requirements\.txt$/,
            /\.env\.example$/,
            /\.md$/,
        ],
    },
    rebuildConfig: {},
    makers: [
        {
            name: "@electron-forge/maker-squirrel",
            config: {},
        },
        {
            name: "@electron-forge/maker-zip",
            platforms: ["darwin"],
        },
        {
            name: "@electron-forge/maker-deb",
            config: {},
        },
        {
            name: "@electron-forge/maker-rpm",
            config: {},
        },
    ],
    plugins: [
        {
            name: "@electron-forge/plugin-webpack",
            config: {
                mainConfig: "./webpack.main.config.js",
                externals: [
                    "supergateway",
                    "@modelcontextprotocol/server-filesystem",
                ],
                renderer: {
                    config: "./webpack.renderer.config.js",
                    entryPoints: [
                        {
                            html: "./src/renderer/main/index.html",
                            js: "./src/renderer/main/index.tsx",
                            name: "main_window",
                            preload: {
                                js: "./src/preload/main-preload.js",
                            },
                        },
                        {
                            html: "./src/renderer/orb/index.html",
                            js: "./src/renderer/orb/index.tsx",
                            name: "orb_window",
                            preload: {
                                js: "./src/preload/orb-preload.js",
                            },
                        },
                        {
                            html: "./src/renderer/overlay/index.html",
                            js: "./src/renderer/overlay/index.tsx",
                            name: "overlay_window",
                            preload: {
                                js: "./src/preload/overlay-preload.js",
                            },
                        },
                    ],
                },
            },
        },
        {
            name: "@electron-forge/plugin-auto-unpack-natives",
            config: {},
        },
        // Fuses are used to enable/disable various Electron functionality
        // at package time, before code signing the application
        new FusesPlugin({
            version: FuseVersion.V1,
            [FuseV1Options.RunAsNode]: true,
            [FuseV1Options.EnableCookieEncryption]: true,
            [FuseV1Options.EnableNodeOptionsEnvironmentVariable]: false,
            [FuseV1Options.EnableNodeCliInspectArguments]: false,
            [FuseV1Options.EnableEmbeddedAsarIntegrityValidation]: true,
            [FuseV1Options.OnlyLoadAppFromAsar]: true,
        }),
    ],
};
