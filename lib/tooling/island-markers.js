// Island guard (G3-B): the lazy islands (Chat, CommandPalette, ReadmeSheet) must stay out of a route's
// first-load JS. Each island has a string unique to its source; a first-load chunk containing it means an
// eager import. config = { routes: [..], markers: { <island>: <string> } } (scripts/budget.json "islands").
// readFile(path) returns a Buffer or string.
export function checkIslands(stats, config, readFile) {
  const violations = [];
  const checked = [];
  const skipped = [];
  for (const route of config.routes) {
    const entry = stats.find((s) => s.route === route);
    if (!entry) {
      skipped.push(route);
      continue;
    }
    checked.push(route);
    for (const chunk of entry.firstLoadChunkPaths) {
      const text = readFile(chunk).toString('utf8');
      for (const [island, marker] of Object.entries(config.markers)) {
        if (text.includes(marker)) violations.push({ route, chunk, island });
      }
    }
  }
  // A skipped route is only a warning while at least one route was checked; checking nothing is a failure.
  const reason = checked.length === 0 ? 'no configured route is in the manifest, so no island was checked' : null;
  return { ok: violations.length === 0 && reason === null, violations, checked, skipped, reason };
}
