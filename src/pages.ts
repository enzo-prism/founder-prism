import { lazy } from "react";

// Every page loads on demand.
export const Home = lazy(() => import("./home/Home"));
export const Library = lazy(() => import("./App"));
export const Agents = lazy(() => import("./Agents.tsx"));
export const Founders = lazy(() => import("./Founders"));
export const FounderPage = lazy(() => import("./FounderPage"));
export const TopicPage = lazy(() => import("./TopicPage"));
export const About = lazy(() => import("./About"));
export const Privacy = lazy(() => import("./Privacy"));
export const Contact = lazy(() => import("./Contact"));
export const McpPage = lazy(() => import("./mcp/McpPage"));

export const Decisions = lazy(() => import("./decisions/Decisions"));
