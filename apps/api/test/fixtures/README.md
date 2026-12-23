# Test fixtures

`20261222-sample.pmtiles` is a small piece of the basemap, around Suttle Lake, Oregon, at every zoom level. API tests read it, and `pnpm --filter @wwt/web map:local` loads it into the local R2 bucket for development and the end-to-end tests. Elsewhere on the map there is only the overview the sample's outer tiles hold.

It was cut from the Protomaps build of the same date with the [`pmtiles` CLI](https://docs.protomaps.com/pmtiles/cli):

```
pmtiles extract https://build.protomaps.com/20261222.pmtiles 20261222-sample.pmtiles --bbox=-121.83,44.405,-121.77,44.44
```

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), under the ODbL.
