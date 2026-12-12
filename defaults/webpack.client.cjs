const fs = require("fs");
const { promisify } = require("node:util");
const { brotliCompress, gzip, constants } = require("node:zlib");
const path = require("path");
const { createRequire } = require("node:module");
const { fileURLToPath, pathToFileURL } = require("url");

const projectRoot = process.cwd();
const projectRequire = createRequire(path.join(projectRoot, "package.json"));
const ReactFlightWebpackPlugin = projectRequire("react-server-dom-webpack/plugin");
const reactDomRequire = createRequire(projectRequire.resolve("react-dom/package.json"));
const frameworkDistDir = path.resolve(__dirname, "..", "dist");
const clientEntry = process.env.WEBFRAMEZ_REACT_CLIENT_ENTRY
  ? path.resolve(projectRoot, process.env.WEBFRAMEZ_REACT_CLIENT_ENTRY)
  : path.resolve(__dirname, "default-client.js");
let pagesDir = process.env.WEBFRAMEZ_REACT_PAGES_DIR
  ? path.resolve(projectRoot, process.env.WEBFRAMEZ_REACT_PAGES_DIR)
  : path.resolve(projectRoot, "dist/pages");
let distDir = process.env.WEBFRAMEZ_REACT_DIST_ROOT_DIR
  ? path.resolve(projectRoot, process.env.WEBFRAMEZ_REACT_DIST_ROOT_DIR)
  : path.resolve(projectRoot, "dist");
const runtimePagesDir = process.env.WEBFRAMEZ_REACT_RUNTIME_PAGES_DIR
  ? path.resolve(projectRoot, process.env.WEBFRAMEZ_REACT_RUNTIME_PAGES_DIR)
  : pagesDir;
const isWatchMode = process.argv.includes("--watch");
const mode =
  process.env.NODE_ENV === "production" || (typeof process.env.NODE_ENV === "undefined" && !isWatchMode)
    ? "production"
    : "development";
const frameworkCacheFiles = [
  path.join(frameworkDistDir, "client.js"),
  path.join(frameworkDistDir, "route-slot.js"),
  path.join(frameworkDistDir, "auth.js"),
  path.join(frameworkDistDir, "navigation.js"),
].filter((filePath) => fs.existsSync(filePath));
const frameworkCacheVersion = frameworkCacheFiles
  .map((filePath) => `${path.basename(filePath)}:${fs.statSync(filePath).mtimeMs}:${fs.statSync(filePath).size}`)
  .join("|");

fs.mkdirSync(distDir, { recursive: true });
fs.mkdirSync(pagesDir, { recursive: true });
// Webpack resolves symlinks before matching Flight references (e.g. /var on macOS).
pagesDir = fs.realpathSync(pagesDir);
distDir = fs.realpathSync(distDir);

function getCompilationChunkAssetsByName(compilation) {
  const assetsByName = new Map();
  if (!compilation || !compilation.chunks) {
    return assetsByName;
  }

  for (const chunk of compilation.chunks) {
    const chunkName = chunk.name || chunk.id;
    if (typeof chunkName !== "string") {
      continue;
    }

    const jsFile = Array.from(chunk.files || []).find((fileName) => /^chunks\/.*\.js$/.test(fileName));
    if (jsFile) {
      assetsByName.set(chunkName, jsFile);
    }
  }

  return assetsByName;
}

function getEmittedChunkAssetsByName() {
  const chunksDir = path.join(distDir, "chunks");
  const assetsByName = new Map();
  if (!fs.existsSync(chunksDir)) {
    return assetsByName;
  }

  const fileNames = fs
    .readdirSync(chunksDir)
    .map((fileName) => ({
      fileName,
      mtimeMs: fs.statSync(path.join(chunksDir, fileName)).mtimeMs,
    }))
    .sort((a, b) => b.mtimeMs - a.mtimeMs)
    .map((entry) => entry.fileName);

  for (const fileName of fileNames) {
    const match = fileName.match(/^(.*)-[a-f0-9]+\.js$/i);
    if (match && match[1] && !assetsByName.has(match[1])) {
      assetsByName.set(match[1], "chunks/" + fileName);
    }
  }

  return assetsByName;
}

function normalizeManifestChunkFiles(manifest, assetsByName = getEmittedChunkAssetsByName()) {
  if (assetsByName.size === 0) {
    return false;
  }

  let changed = false;
  for (const value of Object.values(manifest)) {
    if (!value || typeof value !== "object" || !Array.isArray(value.chunks)) {
      continue;
    }

    const nextChunks = value.chunks.map((chunk, index, chunks) => {
      if (index % 2 === 1 && typeof chunks[index - 1] === "string") {
        return assetsByName.get(chunks[index - 1]) || chunk;
      }

      return chunk;
    });

    if (nextChunks.some((chunk, index) => chunk !== value.chunks[index])) {
      value.chunks = nextChunks;
      changed = true;
    }
  }

  return changed;
}


class ClientManifestExportAliasesPlugin {
  apply(compiler) {
    compiler.hooks.afterCompile.tap("ClientManifestExportAliasesPlugin", compilation => {
      // Webpack records parent directories alongside the compiled Flight inputs.
      // Writing the manifest changes the output directory's mtime. Keep watching
      // its individual source files without triggering another build for that write.
      if (compiler.watchMode) compilation.fileDependencies.delete(distDir);
    });

    compiler.hooks.thisCompilation.tap("ClientManifestExportAliasesPlugin", compilation => {
      compilation.hooks.processAssets.tap({ name: "ClientManifestExportAliasesPlugin", stage: compiler.webpack.Compilation.PROCESS_ASSETS_STAGE_REPORT + 1 }, () => {
      const manifestAsset = compilation.getAsset("react-client-manifest.json");
      if (!manifestAsset) return;
      const manifest = JSON.parse(manifestAsset.source.source().toString());
      const assetsByName = getCompilationChunkAssetsByName(compilation);
      let changed = false;

      for (const [key, value] of Object.entries(manifest)) {
        if (!key.startsWith("file://")) {
          continue;
        }

        let absolutePath = null;
        try {
          absolutePath = fileURLToPath(key);
        } catch (error) {
          absolutePath = null;
        }

        if (!absolutePath || !fs.existsSync(absolutePath)) {
          continue;
        }

        const relativeToProject = path.relative(projectRoot, absolutePath).split(path.sep).join("/");
        const relativeAlias = relativeToProject.startsWith(".") ? relativeToProject : `./${relativeToProject}`;
        const aliases = [
          { key, force: false },
          { key: absolutePath, force: false },
          { key: relativeAlias, force: false },
          { key: relativeToProject, force: false },
        ];
        const relativeToPagesDir = path.relative(pagesDir, absolutePath);

        if (!relativeToPagesDir.startsWith("..") && !path.isAbsolute(relativeToPagesDir)) {
          const runtimeAbsolutePath = path.resolve(runtimePagesDir, relativeToPagesDir);
          const runtimeRelativeToProject = path.relative(projectRoot, runtimeAbsolutePath).split(path.sep).join("/");
          const runtimeRelativeAlias = runtimeRelativeToProject.startsWith(".")
            ? runtimeRelativeToProject
            : `./${runtimeRelativeToProject}`;
          aliases.push(
            { key: pathToFileURL(runtimeAbsolutePath).href, force: false },
            { key: runtimeAbsolutePath, force: false },
            { key: runtimeRelativeAlias, force: false },
            { key: runtimeRelativeToProject, force: false },
          );
        }

        const relativeToFrameworkDist = path.relative(frameworkDistDir, absolutePath);
        if (
          !relativeToFrameworkDist.startsWith("..") &&
          !path.isAbsolute(relativeToFrameworkDist) &&
          /\.(js)$/.test(relativeToFrameworkDist) &&
          /^(navigation|route-slot|auth)\.js$/.test(relativeToFrameworkDist)
        ) {
          const cjsAbsolutePath = absolutePath.replace(/\.js$/, ".cjs");
          if (fs.existsSync(cjsAbsolutePath)) {
            const cjsRelativeToProject = path.relative(projectRoot, cjsAbsolutePath).split(path.sep).join("/");
            const cjsRelativeAlias = cjsRelativeToProject.startsWith(".")
              ? cjsRelativeToProject
              : `./${cjsRelativeToProject}`;
            aliases.push(
              { key: pathToFileURL(cjsAbsolutePath).href, force: true },
              { key: cjsAbsolutePath, force: true },
              { key: cjsRelativeAlias, force: true },
              { key: cjsRelativeToProject, force: true },
            );
          }
        }

        for (const alias of aliases) {
          if (alias.force || !(alias.key in manifest)) {
            manifest[alias.key] = value;
            changed = true;
          }
        }

        const source = fs.readFileSync(absolutePath, "utf-8");
        const exportNames = new Set();
        const exportPattern = /exports\.([A-Za-z0-9_$]+)\s*=/g;
        let match = null;
        while ((match = exportPattern.exec(source)) !== null) {
          if (match[1] && match[1] !== "__esModule") {
            exportNames.add(match[1]);
          }
        }

        for (const exportName of exportNames) {
          const exportValue =
            value && typeof value === "object"
              ? {
                  ...value,
                  name: exportName,
                }
              : value;
          for (const alias of aliases) {
            const aliasKey = `${alias.key}#${exportName}`;
            if (alias.force || !(aliasKey in manifest)) {
              manifest[aliasKey] = exportValue;
              changed = true;
            }
          }

          if (exportName === "default") {
            for (const alias of aliases) {
              const aliasKey = `${alias.key}#`;
              if (alias.force || !(aliasKey in manifest)) {
                manifest[aliasKey] = exportValue;
                changed = true;
              }
            }
          }
        }
      }

      if (normalizeManifestChunkFiles(manifest, assetsByName.size > 0 ? assetsByName : undefined)) {
        changed = true;
      }

      if (changed) {
        compilation.updateAsset("react-client-manifest.json", new compiler.webpack.sources.RawSource(JSON.stringify(manifest, null, 2)));
      }
      });
    });
  }
}

// Compress immutable browser assets once at build time, never at request time.
class PrecompressedClientAssetsPlugin {
  apply(compiler) {
    compiler.hooks.thisCompilation.tap("PrecompressedClientAssetsPlugin", (compilation) => {
      compilation.hooks.processAssets.tapPromise({
        name: "PrecompressedClientAssetsPlugin",
        stage: compiler.webpack.Compilation.PROCESS_ASSETS_STAGE_OPTIMIZE_TRANSFER,
      }, async () => {
        const assets = compilation.getAssets().filter(({ name, source }) => /\.(js|css)$/.test(name) && source.size() >= 1024);
        let next = 0;
        await Promise.all(Array.from({ length: Math.min(4, assets.length) }, async () => {
          while (next < assets.length) {
            const { name, source } = assets[next++];
            const body = Buffer.from(source.source());
            const [br, gz] = await Promise.all([
              promisify(brotliCompress)(body, { params: { [constants.BROTLI_PARAM_QUALITY]: 6 } }),
              promisify(gzip)(body, { level: 9 }),
            ]);
            compilation.emitAsset(name + ".br", new compiler.webpack.sources.RawSource(br));
            compilation.emitAsset(name + ".gz", new compiler.webpack.sources.RawSource(gz));
          }
        }));
      });
    });
  }
}

// Opt-in analysis stays outside the public asset directory and never includes sources.
class ClientBundleStatsPlugin {
  apply(compiler) {
    compiler.hooks.done.tap("ClientBundleStatsPlugin", stats => {
      const target = process.env.WEBFRAMEZ_REACT_STATS_FILE;
      if (!target) return;
      const filename = path.resolve(projectRoot, target);
      if (filename === distDir || filename.startsWith(distDir + path.sep)) throw new Error("Bundle stats must be outside the public asset directory");
      fs.mkdirSync(path.dirname(filename), { recursive: true });
      fs.writeFileSync(filename, JSON.stringify(stats.toJson({ all: false, assets: true, chunks: true, chunkModules: true, modules: true, entrypoints: true, source: false }), null, 2));
    });
  }
}

module.exports = {
  mode,
  cache: {
    type: "filesystem",
    version: frameworkCacheVersion,
    buildDependencies: {
      config: [__filename, ...frameworkCacheFiles],
    },
  },
  entry: {
    client: clientEntry,
  },
  output: {
    path: distDir,
    filename: "client.js",
    chunkFilename: "chunks/[name]-[contenthash].js",
    publicPath: "auto",
  },
  resolve: {
    extensions: [".tsx", ".ts", ".js"],
    modules: [path.resolve(projectRoot, "node_modules"), "node_modules"],
    alias: {
      // Share one auth context across CommonJS application modules and ESM client references.
      "@webtypen/webframez-react/auth$": path.join(frameworkDistDir, "auth.js"),
      react: path.resolve(projectRoot, "node_modules", "react"),
      "react-dom": path.resolve(projectRoot, "node_modules", "react-dom"),
      "react/jsx-runtime": path.resolve(projectRoot, "node_modules", "react", "jsx-runtime.js"),
      "react/jsx-dev-runtime": path.resolve(projectRoot, "node_modules", "react", "jsx-dev-runtime.js"),
      // Resolve React DOM's own scheduler, including pnpm's isolated layout.
      scheduler: path.dirname(reactDomRequire.resolve("scheduler/package.json")),
    },
  },
  watchOptions: {
    aggregateTimeout: 150,
    poll: Number(process.env.WEBFRAMEZ_REACT_WATCH_POLL || 1000),
    ignored: [
      path.resolve(projectRoot, "node_modules", "**"),
      // Compiled Client Components inside dist are inputs to the Flight build.
      // Ignore only emitted assets so a tsc watch update triggers a rebuild.
      path.resolve(distDir, "chunks", "**"),
      path.resolve(distDir, "client.js*"),
      path.resolve(distDir, "react-*-manifest.json"),
      path.resolve(distDir, "styles.css*"),
      path.resolve(projectRoot, "build", "node_modules", "**"),
    ],
  },
  module: {
    rules: [
      {
        test: /\.[tj]sx?$/,
        exclude: /node_modules/,
        use: {
          loader: "ts-loader",
          options: {
            transpileOnly: true,
          },
        },
      },
    ],
  },
  optimization: {
    // Keep the bootstrap self-contained; Flight manifests list every async dependency.
    splitChunks: { chunks: "async" },
    runtimeChunk: false,
    moduleIds: "named",
    chunkIds: "named",
  },
  plugins: [
    new ReactFlightWebpackPlugin({
      isServer: false,
      clientReferences: [
        {
          directory: pagesDir,
          recursive: true,
          include: /\.js$/,
        },
        {
          directory: frameworkDistDir,
          recursive: false,
          include: /(navigation|route-slot|auth)\.js$/,
        },
      ],
    }),
    new ClientManifestExportAliasesPlugin(),
    new ClientBundleStatsPlugin(),
    ...(mode === "production" ? [new PrecompressedClientAssetsPlugin()] : []),
  ],
};
