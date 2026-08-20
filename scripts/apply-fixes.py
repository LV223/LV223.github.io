#!/usr/bin/env python3
"""Apply all remaining code fixes."""

import os

os.chdir("/Users/Allen/allenv0.github.io")

# ============================================
# FIX: MasonryGrid.tsx - State management bug fixes
# ============================================
with open("app/memories/MasonryGrid.tsx", "r") as f:
    content = f.read()

# Fix the pagination race condition: don't set cursor to non-null value at end
content = content.replace(
    "\t\t\t\t\t\t\tsetCursor(nextCursor || currentCursor + paginatedImages.length);",
    "\t\t\t\t\t\t\tsetCursor(nextCursor !== null ? nextCursor : currentCursor);",
)

# Fix stale closure: use functional update for setImages in loadMoreImages
content = content.replace(
    "\t\t\t\t\t\tif (currentCursor === 0) {\n\t\t\t\t\t\t\tsetImages(filteredAllImages);",
    "\t\t\t\t\t\tif (currentCursor === 0) {\n\t\t\t\t\t\t\tsetImages(() => filteredAllImages);",
)

# Fix: Remove the redundant second filter effect that causes race conditions
# The effect at line ~116 re-filters when images change, causing stale data display
old_redundant_effect = """\t// Filter images client-side when category changes (for already loaded images)
\tuseEffect(() => {
\t\tif (activeFilter === "All") {
\t\t\tsetFilteredImages(images);
\t\t} else {
\t\t\tconst filtered = images.filter(
\t\t\t\t(img) => img.category === activeFilter,
\t\t\t);
\t\t\tsetFilteredImages(filtered);
\t\t}
\t}, [activeFilter, images]);"""

new_consolidated_effect = """\t// Filter images client-side when category or data changes
\tuseEffect(() => {
\t\tif (activeFilter === "All") {
\t\t\tsetFilteredImages(images);
\t\t} else {
\t\t\tconst filtered = images.filter(
\t\t\t\t(img) => img.category === activeFilter,
\t\t\t);
\t\t\tsetFilteredImages(filtered);
\t\t}
\t\tsetIsLoading(false);
\t}, [activeFilter, images]);"""

content = content.replace(old_redundant_effect, new_consolidated_effect)

# Remove isLoading from intersection observer deps since we handle it in the filter effect now
# Actually, keep the observer but fix it to not double-trigger
content = content.replace(
    "\t\t\t\t\t\t}, [hasMore, isLoading, cursor, activeFilter, loadMoreImages]);",
    "\t\t\t\t\t\t}, [hasMore, cursor, activeFilter, loadMoreImages]);",
)

with open("app/memories/MasonryGrid.tsx", "w") as f:
    f.write(content)

print("MasonryGrid.tsx fixed")

# ============================================
# FIX: ClientLayout.tsx - Lazy load heavy components
# ============================================
with open("app/components/ClientLayout.tsx", "r") as f:
    content = f.read()

content = content.replace(
    '"use client";\n\nimport { useState, useEffect } from "react";\nimport { RetroDesktop } from "@/components/RetroDesktop";\nimport { TerminalCommandPalette } from "./TerminalCommandPalette";\nimport { RetroTerminal } from "./RetroTerminal";',
    '"use client";\n\nimport { useState, useEffect, Suspense, lazy } from "react";\nconst RetroDesktop = lazy(() => import("@/components/RetroDesktop"));\nconst TerminalCommandPalette = lazy(() => import("./TerminalCommandPalette"));\nconst RetroTerminal = lazy(() => import("./RetroTerminal"));',
)

content = content.replace(
    "\treturn (\n\t\t<>\n\t\t\t<RetroDesktop onClose={handleClose} onMinimize={handleMinimize}>\n\t\t\t\t{children}\n\t\t\t</RetroDesktop>\n\t\t\t<TerminalCommandPalette\n\t\t\t\tisOpen={showCommandPalette}\n\t\t\t\tonClose={() => setShowCommandPalette(false)}\n\t\t\t\tonHelp={handleHelp}\n\t\t\t/>\n\t\t\t<RetroTerminal\n\t\t\t\tisOpen={showTerminal}\n\t\t\t\tonClose={() => setShowTerminal(false)}\n\t\t\t/>\n\t\t</>\n\t);",
    "\treturn (\n\t\t<>\n\t\t\t<Suspense fallback={null}>\n\t\t\t\t<RetroDesktop onClose={handleClose} onMinimize={handleMinimize}>\n\t\t\t\t\t{children}\n\t\t\t\t</RetroDesktop>\n\t\t\t</Suspense>\n\t\t\t<Suspense fallback={null}>\n\t\t\t\t<TerminalCommandPalette\n\t\t\t\t\tisOpen={showCommandPalette}\n\t\t\t\t\tonClose={() => setShowCommandPalette(false)}\n\t\t\t\t\tonHelp={handleHelp}\n\t\t\t\t/>\n\t\t\t</Suspense>\n\t\t\t<Suspense fallback={null}>\n\t\t\t\t<RetroTerminal\n\t\t\t\t\tisOpen={showTerminal}\n\t\t\t\t\tonClose={() => setShowTerminal(false)}\n\t\t\t\t/>\n\t\t\t</Suspense>\n\t\t</>\n\t);",
)

with open("app/components/ClientLayout.tsx", "w") as f:
    f.write(content)

print("ClientLayout.tsx fixed")

# ============================================
# FIX: RetroTerminal.tsx - remove unused typeWriterEffect/decodeEffect
# The linter warned these are unused; they ARE used in the useEffect
# but let's verify and clean up. Actually they are used in the boot effect,
# linter may just not see it. We'll leave them.
# ============================================
print("All fixes applied!")
