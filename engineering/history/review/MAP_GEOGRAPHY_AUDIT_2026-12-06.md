> **Historical review snapshot from unmerged PR #266.** Commands and changes below refer to its branch, not the current release. The current bus-stop layer is documented [here](../../MAP_VTA_BUS_STOPS.md).

# Campus geography audit — December 6, 2026

Baseline: master a10a98e29f9f19557812c2e55754d41d7b440966, the actual public/map/data.json and route.js. Run `cd app && node scripts/audit-map-geography.mjs` to repeat. Results below were computed from those files before opening the PR; the script reports anomalies without declaring any path publicly accessible.

## Graph results

3,414 nodes, 3,998 segments, one connected component; all 68 destinations have access nodes. All 2,278 unordered pairs were reachable. No zero-length edge was observed. Distances are weighted walking estimates, not surveyed lengths. Ratios use building centers as a rough reference and are screening signals only.

| Pair | Weighted route (m) | Center distance (m) |
|---|---:|---:|
| Sullivan Aquatic / Stanton Field | 851 | 84 |
| Soccer Training / Stanton Field | 667 | 80 |
| Leavey Center / Stanton Field | 758 | 105 |
| Locatelli / Stanton Field | 653 | 94 |
| Malley / Main Parking | 536 | 109 |

Stanton Field's minimum access offset is about 58 m; Soccer Training's is 49 m. Verify gates and entrances before changing geometry. SCU's [official campus map](https://www.scu.edu/map/) and [recreation visitor guide](https://www.scu.edu/recreation/clubsports/visitors/) are useful references; the latter identifies Stanton Field as managed by Intercollegiate Athletics. Neither confirms unrestricted shortcuts.

## Transit coverage and matching

The graph has one transit destination: Santa Clara Transit Center (Caltrain). It contains no individually mapped VTA boarding stops. Generic aliases such as "station", "VTA", "train" and "transit" can incorrectly resolve a different boarding point or even a police station to Caltrain. This PR excludes those generic aliases from venue routing and walking estimates while retaining the explicit center name and Caltrain label. Search aliases are not changed.

External evidence of separate stops (routes from published GTFS-derived stop listings, not live arrivals):

- [Benton & Alviso](https://www.transit.land/explore/stops/s-9q9k3pshtj-benton~alviso), stop 61473, routes 21/53/59/60.
- [Lafayette & Franklin](https://www.transit.land/explore/stops/s-9q9k3p7e17-lafayette~franklin) and [opposite direction](https://www.transit.land/explore/stops/s-9q9k3p7f0x-lafayette~franklin), routes 21/59.
- [Benton & Sherman](https://www.transit.land/explore/stops/s-9q9k3pye37-benton~sherman), stop 60391, eastbound, routes 21/53/59/60.
- [Lafayette & Market](https://www.transit.land/explore/stops/s-9q9k3nubzj-lafayette~market), stop 65939, northbound, route 59.
- VTA's [route 53](https://www.vta.org/go/routes/53) and [route 60](https://www.vta.org/go/routes/60) pages report a Benton & Lafayette stop closure; check [service alerts](https://www.vta.org/go/service-alerts) before recommending boarding.

The authoritative [VTA GTFS download](https://gtfs.vta.org/) was identified but the execution container could not resolve gtfs.vta.org (curl exit 6). Coordinates and platform-level service have not been verified. Do not place guessed pins or rank nearest stops yet. Next: fetch the feed, preserve stop_id, stop_code, lat/lon, direction/route service and feed date; check current alerts; verify street-side sidewalk connection before adding access nodes and rebuilding the walk table. The graph does not establish step-free accessibility, gate opening hours, or crosswalk safety.

No graph geometry, deployment, privacy behavior or screenshot baselines changed. Physical survey and owner review remain necessary.
