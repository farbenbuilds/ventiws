# ventiws benchmark history

This branch is the durable, machine-readable history for `echo-throughput-v2`.
See [the contract](contracts/CONTRACT-v2-ef594e1020da8b0020af23222d06e8e375d733fe958c5861b728b887f0fbb78f.md) for the guarantee and reproduction procedure.
`index.json` retains the active series; the table below shows the latest
100 runs. Earlier series stay as `index-<benchmark-id>.json`
beside the records.

## Latest results

Median round trips per second; the last column is the gate ratio.

| payload | ws | ventiws | ventiws-engine | uWebSockets.js | socket.io | ventiws vs ws |
| --- | --- | --- | --- | --- | --- | --- |
| 64 B | 49,650 | 50,517 | 19,505 | 55,382 | 17,330 | 1.017 |
| 1024 B | 43,559 | 45,448 | 18,717 | 50,485 | 16,469 | 1.043 |
| 16384 B | 16,020 | 20,223 | 11,188 | 21,656 | 9,838 | 1.262 |
| 32768 B | 9,294 | 12,310 | 7,855 | 13,754 | 6,654 | 1.325 |

## Recorded runs

| Recorded UTC | Commit | Median ratio vs ws | Worst row | Gate | Evidence |
| --- | --- | --- | --- | --- | --- |
| 2027-01-02T11:53:33.868Z | `10ed705ec979` | 1.153 | 64 B | pass | [record](records/2027/53291807351-1-10ed705ec979.json) |
| 2027-01-01T13:10:11.896Z | `10ed705ec979` | 1.195 | 64 B | pass | [record](records/2027/53141542358-1-10ed705ec979.json) |
| 2026-12-31T12:43:04.174Z | `10ed705ec979` | 1.154 | 64 B | pass | [record](records/2026/52964664227-1-10ed705ec979.json) |
| 2026-12-30T12:16:41.369Z | `10ed705ec979` | 1.160 | 64 B | pass | [record](records/2026/52745280825-1-10ed705ec979.json) |
| 2026-12-29T13:11:57.537Z | `10ed705ec979` | 1.140 | 64 B | pass | [record](records/2026/52523717106-1-10ed705ec979.json) |
| 2026-12-28T13:35:27.338Z | `10ed705ec979` | 1.140 | 64 B | pass | [record](records/2026/52303926041-1-10ed705ec979.json) |
| 2026-12-27T11:27:32.853Z | `10ed705ec979` | 1.146 | 64 B | pass | [record](records/2026/52100151975-1-10ed705ec979.json) |
| 2026-12-26T11:30:09.982Z | `10ed705ec979` | 1.145 | 64 B | pass | [record](records/2026/51938659505-1-10ed705ec979.json) |
| 2026-12-25T12:02:53.049Z | `10ed705ec979` | 1.134 | 64 B | pass | [record](records/2026/51779083771-1-10ed705ec979.json) |
| 2026-12-24T11:54:47.009Z | `10ed705ec979` | 1.178 | 64 B | pass | [record](records/2026/51577476404-1-10ed705ec979.json) |
| 2026-12-23T11:55:39.908Z | `10ed705ec979` | 1.162 | 64 B | pass | [record](records/2026/51322810387-1-10ed705ec979.json) |
| 2026-12-22T11:59:11.899Z | `10ed705ec979` | 1.141 | 64 B | pass | [record](records/2026/51049296937-1-10ed705ec979.json) |
| 2026-12-21T12:55:34.445Z | `dd20250cde7e` | 1.157 | 64 B | pass | [record](records/2026/50799076730-1-dd20250cde7e.json) |
| 2026-12-21T12:37:47.626Z | `cd748fc6eba1` | 1.205 | 64 B | pass | [record](records/2026/50797693492-1-cd748fc6eba1.json) |
| 2026-12-21T12:16:39.940Z | `22ddce015451` | 1.081 | 64 B | fail | [record](records/2026/50795561290-1-22ddce015451.json) |
| 2026-12-21T10:53:49.481Z | `2e90116e44d5` | 1.058 | 64 B | fail | [record](records/2026/50781772601-1-2e90116e44d5.json) |
| 2026-12-21T10:17:06.893Z | `ff1b8e13e451` | 1.078 | 64 B | pass | [record](records/2026/50776365210-1-ff1b8e13e451.json) |
| 2026-12-21T10:03:05.410Z | `9ca67f81b8b7` | 1.049 | 64 B | fail | [record](records/2026/50773077634-1-9ca67f81b8b7.json) |
| 2026-12-21T08:46:13.086Z | `0d1e9d833f80` | 0.948 | 64 B | fail | [record](records/2026/50758535334-1-0d1e9d833f80.json) |
| 2026-12-20T10:37:34.520Z | `e5db6d54d546` | 0.989 | 64 B | fail | [record](records/2026/50612051887-1-e5db6d54d546.json) |
| 2026-12-19T10:32:51.413Z | `e5db6d54d546` | 0.976 | 64 B | fail | [record](records/2026/50474523104-1-e5db6d54d546.json) |
| 2026-12-18T10:55:18.297Z | `e5db6d54d546` | 1.102 | 64 B | fail | [record](records/2026/50277863736-1-e5db6d54d546.json) |
| 2026-12-17T11:18:41.383Z | `e5db6d54d546` | 1.068 | 64 B | fail | [record](records/2026/50037769202-1-e5db6d54d546.json) |
| 2026-12-16T15:44:00.348Z | `e5db6d54d546` | 1.063 | 64 B | fail | [record](records/2026/49833067535-1-e5db6d54d546.json) |
| 2026-12-16T00:46:59.757Z | `e5db6d54d546` | 1.068 | 64 B | fail | [record](records/2026/49684130269-1-e5db6d54d546.json) |
| 2026-12-14T21:23:41.325Z | `e5db6d54d546` | 1.081 | 64 B | pass | [record](records/2026/49393304131-1-e5db6d54d546.json) |
| 2026-12-13T19:30:02.131Z | `e5db6d54d546` | 1.063 | 64 B | fail | [record](records/2026/49151890075-1-e5db6d54d546.json) |
| 2026-12-12T20:18:46.210Z | `e5db6d54d546` | 0.956 | 64 B | fail | [record](records/2026/49018329172-1-e5db6d54d546.json) |
| 2026-12-11T21:19:31.198Z | `e5db6d54d546` | 1.083 | 64 B | fail | [record](records/2026/48874933939-1-e5db6d54d546.json) |
| 2026-12-10T20:14:32.166Z | `e5db6d54d546` | 1.033 | 64 B | pass | [record](records/2026/48633295293-1-e5db6d54d546.json) |
| 2026-12-09T18:22:38.060Z | `e5db6d54d546` | 1.053 | 64 B | pass | [record](records/2026/48368722161-1-e5db6d54d546.json) |
| 2026-12-08T16:10:06.589Z | `e5db6d54d546` | 0.949 | 64 B | fail | [record](records/2026/48096331001-1-e5db6d54d546.json) |
| 2026-12-07T15:58:07.528Z | `e5db6d54d546` | 1.073 | 1024 B | pass | [record](records/2026/47857286423-1-e5db6d54d546.json) |
| 2026-12-06T14:11:18.718Z | `e5db6d54d546` | 0.950 | 64 B | fail | [record](records/2026/47656402925-1-e5db6d54d546.json) |
| 2026-12-05T13:46:04.517Z | `e5db6d54d546` | 1.078 | 64 B | fail | [record](records/2026/47525187061-1-e5db6d54d546.json) |
| 2026-12-04T05:50:57.126Z | `e5db6d54d546` | 0.949 | 64 B | fail | [record](records/2026/47273169717-1-e5db6d54d546.json) |
| 2026-12-03T04:14:38.323Z | `e5db6d54d546` | 1.067 | 64 B | pass | [record](records/2026/47031735742-1-e5db6d54d546.json) |
| 2026-12-01T23:05:24.787Z | `e5db6d54d546` | 1.067 | 64 B | fail | [record](records/2026/46763731659-1-e5db6d54d546.json) |
| 2026-11-30T16:13:19.108Z | `e5db6d54d546` | 0.963 | 64 B | fail | [record](records/2026/46453568541-1-e5db6d54d546.json) |
| 2026-11-29T13:48:18.347Z | `e5db6d54d546` | 1.063 | 64 B | fail | [record](records/2026/46267975204-1-e5db6d54d546.json) |
| 2026-11-28T13:35:50.878Z | `e5db6d54d546` | 1.064 | 64 B | pass | [record](records/2026/46148621064-1-e5db6d54d546.json) |
| 2026-11-27T14:20:25.123Z | `e5db6d54d546` | 1.065 | 64 B | pass | [record](records/2026/46011777732-1-e5db6d54d546.json) |
| 2026-11-26T14:15:50.242Z | `e5db6d54d546` | 1.083 | 64 B | pass | [record](records/2026/45834566136-1-e5db6d54d546.json) |
| 2026-11-25T14:52:25.393Z | `e5db6d54d546` | 1.089 | 64 B | fail | [record](records/2026/45635528548-1-e5db6d54d546.json) |
| 2026-11-24T15:13:58.025Z | `e5db6d54d546` | 1.070 | 64 B | fail | [record](records/2026/45420084160-1-e5db6d54d546.json) |
| 2026-11-23T15:12:03.461Z | `e5db6d54d546` | 1.083 | 64 B | fail | [record](records/2026/45199166282-1-e5db6d54d546.json) |
| 2026-11-22T13:10:55.169Z | `e5db6d54d546` | 0.954 | 64 B | fail | [record](records/2026/45023551226-1-e5db6d54d546.json) |
| 2026-11-21T13:08:59.936Z | `e5db6d54d546` | 1.055 | 64 B | pass | [record](records/2026/44905655660-1-e5db6d54d546.json) |
| 2026-11-20T13:25:02.904Z | `e5db6d54d546` | 1.067 | 64 B | fail | [record](records/2026/44741790282-1-e5db6d54d546.json) |
| 2026-11-19T13:43:16.550Z | `e5db6d54d546` | 1.069 | 64 B | fail | [record](records/2026/44533706964-1-e5db6d54d546.json) |
| 2026-11-18T13:27:34.993Z | `e5db6d54d546` | 1.073 | 64 B | fail | [record](records/2026/44311183226-1-e5db6d54d546.json) |
| 2026-11-17T13:52:53.596Z | `e5db6d54d546` | 1.078 | 64 B | fail | [record](records/2026/44094461855-1-e5db6d54d546.json) |
| 2026-11-16T13:09:25.494Z | `e5db6d54d546` | 1.058 | 64 B | fail | [record](records/2026/43870735286-1-e5db6d54d546.json) |
| 2026-11-15T12:17:05.048Z | `e5db6d54d546` | 1.071 | 64 B | fail | [record](records/2026/43711730078-1-e5db6d54d546.json) |
| 2026-11-14T11:57:57.322Z | `e5db6d54d546` | 1.038 | 64 B | pass | [record](records/2026/43590815918-1-e5db6d54d546.json) |
| 2026-11-13T12:51:08.797Z | `e5db6d54d546` | 0.945 | 64 B | fail | [record](records/2026/43424325729-1-e5db6d54d546.json) |
| 2026-11-12T13:24:33.412Z | `e5db6d54d546` | 0.947 | 64 B | fail | [record](records/2026/43222222393-1-e5db6d54d546.json) |
| 2026-11-11T12:18:08.431Z | `e5db6d54d546` | 1.041 | 64 B | pass | [record](records/2026/43016094596-1-e5db6d54d546.json) |
| 2026-11-10T13:16:47.393Z | `e5db6d54d546` | 0.940 | 1024 B | fail | [record](records/2026/42818495828-1-e5db6d54d546.json) |
| 2026-11-09T13:31:36.370Z | `e5db6d54d546` | 0.947 | 64 B | fail | [record](records/2026/42621805081-1-e5db6d54d546.json) |
| 2026-11-08T11:43:14.704Z | `e5db6d54d546` | 1.065 | 64 B | fail | [record](records/2026/42475422186-1-e5db6d54d546.json) |
| 2026-11-07T11:31:18.504Z | `e5db6d54d546` | 1.048 | 64 B | pass | [record](records/2026/42367000370-1-e5db6d54d546.json) |
| 2026-11-06T12:41:35.123Z | `e5db6d54d546` | 1.050 | 64 B | pass | [record](records/2026/42216141262-1-e5db6d54d546.json) |
| 2026-11-05T12:46:35.650Z | `e5db6d54d546` | 1.068 | 64 B | fail | [record](records/2026/42027722502-1-e5db6d54d546.json) |
| 2026-11-04T12:47:39.971Z | `e5db6d54d546` | 0.926 | 64 B | fail | [record](records/2026/41827940978-1-e5db6d54d546.json) |
| 2026-11-03T12:17:58.776Z | `e5db6d54d546` | 1.070 | 1024 B | pass | [record](records/2026/41632340605-1-e5db6d54d546.json) |
| 2026-11-02T13:06:17.653Z | `e5db6d54d546` | 0.948 | 64 B | fail | [record](records/2026/41446052376-1-e5db6d54d546.json) |
| 2026-11-01T11:48:20.371Z | `e5db6d54d546` | 1.059 | 64 B | pass | [record](records/2026/41301539703-1-e5db6d54d546.json) |
| 2026-10-31T10:58:37.006Z | `e5db6d54d546` | 0.945 | 64 B | fail | [record](records/2026/41192794386-1-e5db6d54d546.json) |
| 2026-10-30T11:11:06.694Z | `e5db6d54d546` | 1.067 | 64 B | pass | [record](records/2026/41044260669-1-e5db6d54d546.json) |
| 2026-10-29T11:18:31.574Z | `e5db6d54d546` | 1.065 | 64 B | pass | [record](records/2026/40861560463-1-e5db6d54d546.json) |
| 2026-10-28T11:09:50.130Z | `e5db6d54d546` | 0.960 | 64 B | fail | [record](records/2026/40673847145-1-e5db6d54d546.json) |
| 2026-10-27T10:16:30.206Z | `e5db6d54d546` | 0.973 | 64 B | fail | [record](records/2026/40484171728-1-e5db6d54d546.json) |
| 2026-10-26T10:30:19.623Z | `e5db6d54d546` | 1.044 | 64 B | pass | [record](records/2026/40306039308-1-e5db6d54d546.json) |
| 2026-10-25T09:34:35.349Z | `47bc3130e694` | 1.079 | 64 B | pass | [record](records/2026/40179732906-1-47bc3130e694.json) |
| 2026-10-24T09:26:41.772Z | `47bc3130e694` | 0.960 | 64 B | fail | [record](records/2026/40079976852-1-47bc3130e694.json) |
| 2026-10-23T09:54:53.536Z | `319c0a6beb64` | 0.949 | 64 B | fail | [record](records/2026/39931669354-1-319c0a6beb64.json) |
| 2026-10-23T05:40:21.705Z | `f2e3c1f17558` | 1.069 | 64 B | pass | [record](records/2026/39905572009-1-f2e3c1f17558.json) |
| 2026-10-22T14:09:03.924Z | `8383c7ef3f14` | 0.993 | 64 B | fail | [record](records/2026/39789168511-1-8383c7ef3f14.json) |
| 2026-10-22T09:51:29.398Z | `8a7dfd271b2e` | 1.009 | 64 B | fail | [record](records/2026/39755708101-1-8a7dfd271b2e.json) |
| 2026-10-21T09:51:47.956Z | `8a7dfd271b2e` | 0.986 | 64 B | fail | [record](records/2026/39576851951-1-8a7dfd271b2e.json) |
| 2026-10-20T09:56:45.510Z | `8a7dfd271b2e` | 0.975 | 64 B | fail | [record](records/2026/39401088026-1-8a7dfd271b2e.json) |
| 2026-10-19T10:22:50.456Z | `8a7dfd271b2e` | 1.053 | 64 B | pass | [record](records/2026/39234429514-1-8a7dfd271b2e.json) |
| 2026-10-18T09:21:05.111Z | `8a7dfd271b2e` | 0.979 | 64 B | fail | [record](records/2026/39113268241-1-8a7dfd271b2e.json) |
| 2026-10-17T08:59:23.624Z | `8a7dfd271b2e` | 1.049 | 64 B | pass | [record](records/2026/39018120229-1-8a7dfd271b2e.json) |
| 2026-10-16T09:29:04.734Z | `8a7dfd271b2e` | 1.012 | 64 B | fail | [record](records/2026/38878094064-1-8a7dfd271b2e.json) |
| 2026-10-15T09:39:40.555Z | `8a7dfd271b2e` | 0.975 | 64 B | fail | [record](records/2026/38711268083-1-8a7dfd271b2e.json) |
| 2026-10-14T10:02:56.350Z | `8a7dfd271b2e` | 1.006 | 64 B | fail | [record](records/2026/38543452233-1-8a7dfd271b2e.json) |
| 2026-10-13T12:22:02.152Z | `8a7dfd271b2e` | 0.994 | 64 B | fail | [record](records/2026/38393479987-1-8a7dfd271b2e.json) |
| 2026-10-12T12:30:39.599Z | `8a7dfd271b2e` | 1.083 | 64 B | pass | [record](records/2026/38247227011-1-8a7dfd271b2e.json) |
| 2026-10-11T11:21:03.608Z | `8a7dfd271b2e` | 0.982 | 64 B | fail | [record](records/2026/38133563082-1-8a7dfd271b2e.json) |
| 2026-10-06T11:37:13.384Z | `3f84ca5d2144` | 1.059 | 64 B | pass | [record](records/2026/37455799609-1-3f84ca5d2144.json) |
| 2026-10-06T07:48:31.257Z | `8aa0fa99f4b9` | 0.998 | 64 B | fail | [record](records/2026/37428759300-1-8aa0fa99f4b9.json) |
| 2026-10-06T04:16:38.301Z | `2bcc3fed5032` | 1.085 | 64 B | pass | [record](records/2026/37411204448-1-2bcc3fed5032.json) |
| 2026-10-05T11:59:18.466Z | `3934e535cc3f` | 1.080 | 64 B | pass | [record](records/2026/37304097047-1-3934e535cc3f.json) |
| 2026-10-04T11:10:21.344Z | `3934e535cc3f` | 0.975 | 64 B | fail | [record](records/2026/37196025220-1-3934e535cc3f.json) |
| 2026-10-03T23:43:28.765Z | `33e2ab6c5f98` | 1.081 | 64 B | pass | [record](records/2026/37161839106-1-33e2ab6c5f98.json) |
