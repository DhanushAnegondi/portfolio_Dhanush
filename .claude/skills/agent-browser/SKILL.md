---
name: agent-browser
description: Browser automation CLI for AI agents. Use when the user needs to interact with websites, including navigating pages, filling forms, clicking buttons, taking screenshots, extracting data, testing web apps, or automating any browser task. Triggers include requests to "open a website", "fill out a form", "click a button", "take a screenshot", "scrape data from a page", "test this web app", "login to a site", "automate browser actions", or any task requiring programmatic web interaction. Also use for exploratory testing, dogfooding, QA, bug hunts, or reviewing app quality. Also use for automating Electron desktop apps (VS Code, Slack, Discord, Figma, Notion, Spotify), checking Slack unreads, sending Slack messages, searching Slack conversations, running browser automation in Vercel Sandbox microVMs, or using AWS Bedrock AgentCore cloud browsers.
allowed-tools: Bash(agent-browser:*)
---

# agent-browser

Fast browser automation CLI for AI agents. Chrome/Chromium via CDP with accessibility-tree snapshots and compact `@eN` element refs.

Install: `npm i -g agent-browser && agent-browser install`

## Start here

This file is a discovery stub, not the usage guide. Before running any `agent-browser` command, load the actual workflow content from the CLI:

```bash
agent-browser skills get core             # start here: the loop, waits, common tasks, troubleshooting
```

The core guide ends with a table of references to load for detailed commands and flags. Use `agent-browser skills get core --full` only when you need every reference at once; it is several times larger.

The CLI serves skill content that matches the installed version. This stub cannot change between releases, which is why it only points at `skills get core`.

## Specialized skills

Load a specialized skill when the task falls outside browser web pages:

```bash
agent-browser skills get electron          # Electron desktop apps (VS Code, Slack, Discord, Figma, ...)
agent-browser skills get slack             # Slack workspace automation
agent-browser skills get dogfood           # Exploratory testing / QA / bug hunts
agent-browser skills get derive-client     # Record a HAR, derive a standalone API client for a site
agent-browser skills get webmcp-gen        # Build and validate WebMCP tools for a page
agent-browser skills get modern-web-guidance  # Apply Modern Web Guidance, then verify the page
agent-browser skills get vercel-sandbox    # agent-browser inside Vercel Sandbox microVMs
agent-browser skills get vercel  # Protected Vercel deployments and flag overrides
agent-browser skills get agentcore         # AWS Bedrock AgentCore cloud browsers
```

Run `agent-browser skills list` to see everything available on the installed version.

## Why agent-browser

- Fast native Rust CLI, not a Node.js wrapper
- Chrome/Chromium via CDP with no Playwright or Puppeteer dependency
- Accessibility-tree snapshots with element refs for reliable interaction
- Sessions, authentication vault, state persistence, video recording
- Specialized skills for Electron apps, Slack, exploratory testing, cloud providers

## In this project

The CLI is not a project dependency. Install it globally when a review needs it (`npm i -g agent-browser && agent-browser install`) or run it with `npx agent-browser`. Nothing here installs it. The site's own review tools (the T3 preview tools, `ego-browser`) stay the first choice for a quick look. Reach for agent-browser when a check needs scripted, repeatable, token-cheap steps: a full-page shot in both viewports and both colour schemes, or a console and errors read.

Commands that matter for the portfolio (syntax from agent-browser.dev/commands; run `agent-browser skills get core` for the version that matches the installed CLI). Add `--session <name>` to every command.

```bash
agent-browser open http://localhost:3000
agent-browser set viewport 1440 900            # desktop; `set viewport 390 844 3` for phone at 3x
agent-browser set media dark                   # also light, reduced-motion
agent-browser wait --load networkidle          # or: wait --text "Experience", wait 800
agent-browser screenshot results/<ticket>/desktop-dark.png
agent-browser console                          # console messages; `errors` for page errors
agent-browser close
```

Save screenshots under `results/<ticket>/` and look at each one before reporting.
