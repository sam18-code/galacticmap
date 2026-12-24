# Galactic Atlas

An interactive map of the Star Wars galaxy, covering both canon and Legends: planets as 3D globes, hyperspace lanes, regions and sectors, battles and faction territories year by year, a route planner, and pages for factions, wars, species, characters and landmarks.

A non-commercial fan project.

## Open it

Open `web/index.html` in a browser, or serve it locally on Windows:

```powershell
powershell -ExecutionPolicy Bypass -File tools\serve.ps1
```

Then go to http://localhost:8138. An internet connection is needed for the map library, fonts and pictures.

## Rebuild the data

1. `tools\fetch.ps1` downloads the wiki articles slowly, one request at a time. It can be stopped and restarted.
2. `tools\build.ps1` builds the map data.
3. `tools\build-lore.ps1` builds the war, species, region, character and landmark pages.

## What is estimated

Exact positions inside a grid square, region and sector outlines, who controlled which area in a given year, distances and character journeys are worked out automatically from the articles. They are not official.

## Credits

- Article texts and facts come from [Wookieepedia](https://starwars.fandom.com) and its contributors, under [CC BY-SA](https://creativecommons.org/licenses/by-sa/3.0/). They have been shortened and reformatted. The data files built from them (`web/data.js`, `web/text`, `web/lore.js`, `web/people.js`, `web/places.js`) are shared under the same licence.
- Pictures load from the wiki and belong to their owners.
- The map is drawn with [MapLibre GL JS](https://maplibre.org).
- Star Wars and everything in it are trademarks and copyright of Lucasfilm Ltd. This project is not affiliated with or endorsed by Lucasfilm or Disney.
