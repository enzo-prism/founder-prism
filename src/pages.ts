import { lazy } from "react";

// Pages other than the library load on demand.
export const Agents = lazy(() => import("./Agents.tsx"));
export const Founders = lazy(() => import("./Founders"));
export const About = lazy(() => import("./About"));
export const McpPage = lazy(() => import("./mcp/McpPage"));
