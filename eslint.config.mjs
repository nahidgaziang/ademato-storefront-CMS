import js from "@eslint/js"
import parser from "@typescript-eslint/parser"

export default [
  { ignores: ["**/.next/**", "**/next-env.d.ts", "**/payload-types.ts", "**/importMap.js"] },
  {
    files: ["**/*.mjs"],
    rules: js.configs.recommended.rules,
    languageOptions: {
      globals: Object.fromEntries(
        [
          "AbortSignal", "Buffer", "URL", "URLSearchParams", "Response", "Request", "Blob",
          "FormData", "TextDecoder", "TextEncoder", "console", "crypto", "fetch", "process",
          "setTimeout", "clearTimeout", "structuredClone",
        ].map((name) => [name, "readonly"])
      ),
    },
  },
  {
    files: ["**/*.{ts,tsx}"],
    languageOptions: { parser },
    rules: {
      ...js.configs.recommended.rules,
      // TypeScript checks declarations, overloads and unused parameters with type information.
      "no-undef": "off",
      "no-redeclare": "off",
      "no-unused-vars": "off",
    },
  },
]
