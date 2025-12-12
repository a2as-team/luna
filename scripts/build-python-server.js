#!/usr/bin/env node

const { spawnSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const SERVER_DIR = path.resolve(__dirname, "..", "src", "server");
const OUTPUT_DIR = path.resolve(__dirname, "..", "resources", "server", "bin");
const BUILD_DIR = path.join(SERVER_DIR, ".pyinstaller");
const UV_CMD = "uv";

function parseArgs(argv) {
    const args = new Set(argv);
    return {
        skip: args.has("--skip"),
        ifMissing: args.has("--if-missing") || args.has("--if-missing-only"),
        force: args.has("--force"),
    };
}

function getExpectedBinaryPath() {
    const filename =
        process.platform === "win32" ? "luna-server.exe" : "luna-server";
    return path.join(OUTPUT_DIR, filename);
}

function ensureUvAvailable() {
    const result = spawnSync(UV_CMD, ["--version"], {
        cwd: SERVER_DIR,
        stdio: "ignore",
    });

    if (result.status !== 0) {
        console.error(
            "\n[build-python-server] Unable to find 'uv'.\n" +
                "Install it from https://github.com/astral-sh/uv and ensure it is on your PATH."
        );
        process.exit(result.status ?? 1);
    }
}

function run(command, args, options = {}) {
    console.log(`\n[build-python-server] ${command} ${args.join(" ")}`);
    const result = spawnSync(command, args, {
        stdio: "inherit",
        ...options,
    });

    if (result.status !== 0) {
        throw new Error(
            `Command '${command}' exited with code ${result.status}`
        );
    }
}

function cleanOutput() {
    if (fs.existsSync(OUTPUT_DIR)) {
        for (const entry of fs.readdirSync(OUTPUT_DIR)) {
            if (entry === ".gitkeep") continue;
            fs.rmSync(path.join(OUTPUT_DIR, entry), {
                recursive: true,
                force: true,
            });
        }
    }

    fs.mkdirSync(OUTPUT_DIR, { recursive: true });
    fs.rmSync(BUILD_DIR, { recursive: true, force: true });
    fs.mkdirSync(BUILD_DIR, { recursive: true });
}

function buildBinary() {
    const dataSeparator = process.platform === "win32" ? ";" : ":";
    const serverSourceDir = path.join(SERVER_DIR, "src");
    const addDataArg = `${serverSourceDir}${dataSeparator}src`;

    const pyInstallerArgs = [
        "run",
        "pyinstaller",
        "src/__main__.py",
        "--name",
        "luna-server",
        "--onefile",
        "--clean",
        "--noconfirm",
        "--distpath",
        OUTPUT_DIR,
        "--workpath",
        BUILD_DIR,
        "--specpath",
        BUILD_DIR,
        "--collect-all",
        "openwakeword",
        "--collect-all",
        "browser_use",
        "--collect-all",
        "google",
        "--collect-all",
        "googleapiclient",
        "--collect-all",
        "google_auth_oauthlib",
        "--collect-all",
        "google_auth",
        "--collect-all",
        "googleadk",
        "--add-data",
        addDataArg,
    ];

    run(UV_CMD, pyInstallerArgs, { cwd: SERVER_DIR });
}

function main() {
    const { skip, ifMissing, force } = parseArgs(process.argv.slice(2));

    if (skip) {
        console.log(
            "[build-python-server] Skipping Python server build (--skip)"
        );
        return;
    }

    const expectedBinaryPath = getExpectedBinaryPath();
    if (ifMissing && !force && fs.existsSync(expectedBinaryPath)) {
        console.log(
            `[build-python-server] Server binary already present at ${expectedBinaryPath} (--if-missing)`
        );
        return;
    }

    ensureUvAvailable();
    cleanOutput();

    console.log(
        "[build-python-server] Syncing Python dependencies via uv lockfile..."
    );
    run(UV_CMD, ["sync"], { cwd: SERVER_DIR });

    console.log(
        "[build-python-server] Building standalone server binary with PyInstaller..."
    );
    buildBinary();

    console.log(`\n[build-python-server] Server binary ready in ${OUTPUT_DIR}`);
}

try {
    main();
} catch (error) {
    console.error("\n[build-python-server] Failed:", error.message);
    process.exit(1);
}
