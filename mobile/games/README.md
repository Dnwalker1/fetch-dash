# Play Games IDs

Put Play Console's IDs file here as `games-ids.xml`:
Play Console > Fetch Dash > Play Games Services > Setup and management >
Achievements (or Leaderboards) > **Get resources** > Android (XML).

`plugins/withFetchGames.js` copies it into the Android app at build time. With
no file, Android builds carry on without Play Games. See docs/play-games.md.
