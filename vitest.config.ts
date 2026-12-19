import react from "@vitejs/plugin-react"
import { defineConfig } from "vitest/config"

export default defineConfig({
  plugins: [react()],
  resolve: {
    tsconfigPaths: true,
  },
  test: {
    // Pure logic tests run in Node; opt into a DOM per file with
    // `// @vitest-environment jsdom` at the top of component tests.
    environment: "node",
    include: ["**/*.test.{ts,tsx}"],
    exclude: ["node_modules/**", ".next/**", "supabase/**", "tests/e2e/**"],
    setupFiles: ["./tests/setup.ts"],
    coverage: {
      provider: "v8",
      reporter: ["text", "html", "lcov"],
      include: ["lib/**", "components/**", "app/**"],
      exclude: ["components/ui/**", "lib/supabase/database.types.ts"],
    },
  },
})
