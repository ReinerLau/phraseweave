// @ts-check

/** @typedef { import("prettier").Config } PrettierConfig */
/** @typedef { import("@ianvs/prettier-plugin-sort-imports").PluginConfig } SortImportsConfig */

/** @type { PrettierConfig | SortImportsConfig } */
export default {
  printWidth: 100,
  singleAttributePerLine: true,
  plugins: ["@ianvs/prettier-plugin-sort-imports"],
  importOrderParserPlugins: ["typescript", "jsx", "decorators-legacy"],
  importOrderTypeScriptVersion: "5.0.0",
  importOrder: ["<TYPES>", "", "<THIRD_PARTY_MODULES>", "", "^[.]"],
};
