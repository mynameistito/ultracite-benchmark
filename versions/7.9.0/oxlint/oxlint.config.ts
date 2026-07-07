import { defineConfig } from "oxlint";
import core from "ultracite/oxlint/core";
import github from "ultracite/oxlint/github";
import sonarjs from "ultracite/oxlint/sonarjs";

export default defineConfig({
  extends: [core, github, sonarjs],
  ignorePatterns: core.ignorePatterns,
});
