/**
 * @ocaise/ui - Design system components
 * Import styles.css once in the consuming root layout.
 */

// Re-export design tokens for components to use
export {
  designTokens,
  designTokens as designTokensDefault,
} from "@ocaise/shared";
export type { DesignTokens } from "@ocaise/shared";
export * from "./components";
export * from "./queue";
export * from "./copy";
