import js from "@eslint/js";
import tseslint from "typescript-eslint";

export default tseslint.config(
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    ignores: ["dist/**", "node_modules/**", "coverage/**"],
  },
  {
    rules: {
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }
      ],
      "@typescript-eslint/no-explicit-any": "warn"
    }
  },
  {
    files: ["src/**/*.ts"],
    ignores: ["src/shared/infrastructure/http/response/http-response.ts"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: "CallExpression[callee.object.name='res'][callee.property.name='json']",
          message: "Do not call res.json() directly. Use sendSuccess/sendCreated/sendRawJson/sendError from http-response.ts."
        },
        {
          selector: "CallExpression[callee.object.name='res'][callee.property.name='send']",
          message: "Do not call res.send() directly. Use the centralized http-response.ts sender."
        },
        {
          selector: "CallExpression[callee.object.object.name='res'][callee.object.property.name='status'][callee.property.name='json']",
          message: "Do not call res.status().json() directly. Use sendSuccess/sendCreated/sendRawJson/sendError from http-response.ts."
        },
        {
          selector: "CallExpression[callee.object.object.name='res'][callee.object.property.name='status'][callee.property.name='send']",
          message: "Do not call res.status().send() directly. Use the centralized http-response.ts sender."
        }
      ]
    }
  }
);
