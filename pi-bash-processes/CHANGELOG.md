# Changelog

## Consumer-impacting changes

### Unreleased

- The Radar bus publishes each task's `title` (bounded like `command`; omitted when it only repeats the command), and a managed `bash` command takes its caller's `intent` as its title, so Radar can label a task row by what it is for rather than by its command.

- A bash command inside its foreground window is no longer drawn as a background task row. The call row carries the head and the live status of the task the call spawned (`running · 2s · 40 lines`), and the partial result streamed into the row is its output tail only; the task row is used once the command outlives the foreground window and actually yields.

- A task's output-dedupe hash is dropped with the task, and the whole map is cleared with the task list at a session boundary. Left behind, it held one entry per bash call for the life of the process, and a dedupe key a later task reused could be compared against an unrelated task's hash.

- Tool results carry a smaller task snapshot: a title that only repeats the command is stored empty, and displays fall back to the command as before. Session files grow more slowly; existing entries are unchanged and still restore.
- `bg_task extend` now renders as a styled task-status row, and background messages without a specialized detail shape use a themed generic card instead of plain text.
- Grouped `result-review` advisories now use the configured `wakeMessageStyle`: compact styled lines by default, ruled cards when requested, and hidden collapsed notifications when configured; expanded views retain task details.
- `bg_task spawn` takes `needsResult` (default `true`). `needsResult: false` marks informational work: its completion is still reported in the batched exit wake, but that wake asks for no retrieval, starts no turn of its own, the task receives no idle result-review advisory, and it never counts as outstanding work for assignment settlement. The flag is persisted, so a restart cannot turn informational work into an owed result. Useful for smoke tests, timing waits and log tails that would otherwise earn a wake turn each.
- The shared bash/background-task guidance now says why a trim costs more in a background task: lines discarded by `| head`, `| tail` or `2>/dev/null` never reach the captured result, so `get output:"full"` cannot return them. It also names sleeping as a wait idiom to avoid (`sleep N; check`, `while …; do sleep N; done`) instead of standing in for the completion wake.

- Background tasks are now TUI-only. In `print`, `json`, `rpc` and any other mode the extension declares no `bash` or `bg_task` and Pi's own `bash` runs unchanged. The compatibility surface is removed with `bg_status`, `bg_task clear`, `bg_task log` and the bounded `bg_task wait` (and its `taskWaitDefaultSeconds` and `taskWaitMaxSeconds` settings); the TUI surface was already `spawn/get/stop/list/extend`. `/bg clear` remains for the operator.
- An exit wake is the result delivery and is no longer held until the run settles: it is sent as steer during a run and starts a turn when idle. It waits only while another task is still running, so tasks finishing together share one message: `exitWakeBatchMs` (default 3000) when idle and `exitWakeRunBatchMs` (default 250) during a run. A lone task, or the last of a group, is delivered at once.
- Result review is now one advisory per unretrieved result, sent without starting a turn at a later idle than the one the completion wake started; it is persisted so a restart does not repeat it. A finished task no longer arms a review interval, and the "Assignment completion is held on unread background results" follow-up is removed. Wake lines now show only the task id and exit code, with the retrieval instruction stated once per message.
- Idle background-task wakes now use Pi's native `triggerTurn` path. Pi 1.2.0 runs these through `before_agent_start`, so the extra user-prompt wake workaround is no longer needed.
- The managed-bash `outputSchema` metadata now matches Pi 1.2.0's built-in bash definition exactly; the structured result shape is unchanged.
- Managed bash no longer rewrites a trailing `| head` / `| tail`: the command reaches the shell exactly as written, and the "applied to the completed output" footer is gone. The shared bash/background-task rules say not to trim output (`| tail`, `| head`, `2>/dev/null`) because a trim hides failures and forces re-runs; retrieve the complete result through `bg_task action:"get" output:"full"`.
- Bash and zsh shells started by the extension now run with `pipefail`, so a failing pipeline stage fails the command. A producer cut off by `head` can therefore exit 141 (SIGPIPE); set `managedShellPipefail` to `false` to restore the previous exit codes.
- The declared tool surface now depends on the Pi session mode. An interactive TUI session gets `bg_task` with exactly `spawn`, `get`, `stop`, `list` and `extend`, and no `bg_status` tool; `print`, `json`, `rpc` and any mode this build does not recognize keep the compatibility surface — the full action set including the bounded `wait`, plus `bg_status`. There is nothing to configure, and an explicit `--tools`/`--exclude-tools` selection is preserved rather than repaired. The guidance the model reads follows the surface: no wake, acknowledgement or schema text names an operation the mode does not declare.
- Reading a task's log file no longer acknowledges its completion. The `pi-bg path`, `pi-bg peek` and `pi-bg read` helpers, the managed-bash read shim, the per-process consume logs and the interactive sleep-as-wait path are removed; those helpers now exit `2` with a migration message naming `pi-bg get <task-id> [--output]`. `pi-bg get` remains the supported route, and it acknowledges only after the requested write succeeds.
- Every background task now gets a soft timeout (10 minutes by default; `defaultSoftTimeoutMs`, per-spawn `softTimeoutMs`, 0 disables). At soft expiry the process keeps running and the agent receives one progress wake per interval asking it to continue (it will ask again in the same interval, or re-arm with `bg_task action: "extend" id:... softTimeoutMs:...`, which starts a fresh window from now, keeps the current interval when `softTimeoutMs` is omitted, and never changes the hard timeout), inspect the result, or stop. Each delivered reminder is itself a review, so the interval is measured from it and the reminder repeats while the task runs; the deadline is persisted across restarts, where a restored live task re-arms it and an already-fired one does not replay. Reminders are excluded from exit/output wake accounting — a later real exit still wakes normally. The interactive TUI now declares `extend`, so the agent can lengthen, shorten or disable a running task's reminder interval instead of only choosing it at spawn.
- Publishes the managed-Bash interop marker so `@vanillagreen/pi-tool-renderer` leaves its execution override intact.
- A TUI session inside Herdr now advertises its running background tasks on its own pane as `pi_bg_running`, `pi_bg_tasks` and `pi_bg_started` (source `pi-bash-processes`). The tokens describe outstanding work rather than the session's state, so a task spawned mid-turn is visible while the agent is still working; they expire after 30 seconds, refresh every 15 seconds while a task runs, and clear at the last completion and on shutdown. Headless and non-Herdr sessions publish nothing, and no command, output or path is ever published.

### 2.1.1

- Session startup keeps fresh task logs when their working directory exists and its name ends in whitespace. Cleanup previously trimmed the name and could delete these files.

### 2.1.0

- New task logs go into one directory per session in the task directory's `lanes/` folder. A session's log directory is deleted once its working directory is gone (a merged worktree), and any log older than 5 days is deleted, when the next session starts. The prune reads only `lanes/`, and in it only real directories this user owns that the package marked as its own, so other folders in the task directory are never touched. Logs written before 2.1.0 stay where they are and are not deleted by the prune, `clear` or the task bound.
- A task's process handle and in-memory output are released once it has exited and its last log write has finished; `log` and exit wakes read the end of the log file instead. A task whose last log write failed or stalled keeps its in-memory output as the record, and a log that cannot be read shows `[log unreadable: <error>]` instead of empty output. At most 50 finished tasks are kept: past that, the oldest finished task is removed with its log. `clear` now deletes the logs of the tasks it removes. A forked session keeps the logs of tasks it copied from the original session. The task list is released when a session ends; the next session restores it from the saved snapshots.

### 2.0.4

- A task that prints a lot no longer makes Pi write the task log synchronously, save the full task state and redraw the widget for every output chunk. Slow task log writes no longer block Pi; the task waits on its output instead.
- A log write that fails loses its bytes, and a log write that stalls loses the output that arrives past a bounded buffer; the log marks each loss with its byte count. In 2.0.3 and earlier a failed write lost its bytes with no mark, and a stalled write blocked Pi.
- Checks of this session's tasks that outlived a Pi restart or reload no longer block Pi at startup or on their 30-second recheck.
- Startup and reload with a long task history no longer slow down.

### 2.0.3

- Settings reads come from memory. A read is answered for one second without touching disk, then the settings files are read again. A change made in the extension manager, or a new session, applies at once; a hand edit to `settings.json` applies within one second. Before, every read went to disk.

### 2.0.2

- The npm install and uninstall helper reports each refusal as an `append-system: <key>=<value>` line followed by the explanation.
- An appendSystem source file that cannot be read is reported and skipped instead of throwing, so the npm install still completes.

### 2.0.1

- Finished tasks disappear from the inline widget after `widgetFinishedRetentionSeconds` without waiting for another task event. Long retention periods use bounded timer waits, and hiding the widget or ending the session clears the timer.
- The extension uses `PI_CODING_AGENT_DIR` only when root-anchored — a drive or UNC share on Windows, a leading `/` on POSIX. Anything else uses `~/.pi/agent`. The install helper is unchanged.

### 2.0.0

- **Breaking**: the settings namespace is renamed from `vstack` to `kendex`, with no compatibility fallback. Configuration previously read from `vstack.extensionManager.config["@vanillagreen/pi-background-tasks"]` in `.pi/settings.json` is now read from `kendex.extensionManager.config["@vanillagreen/pi-background-tasks"]`; settings still stored under the old key are ignored and this package silently falls back to its defaults until the key is renamed. The `package.json` block that declares these settings is renamed from `"vstack"` to `"kendex"` to match.
- **Breaking**: cross-extension interop symbols move from the `vstack.*` to the `kendex.*` `Symbol.for` registry (`kendex.background-tasks.installed`, `kendex.pi.activity`, `kendex.pi.mini-dashboard-stack`, `kendex.pi.modal-lock`, `kendex.pi.project-trust`). Symbol identity is the interop contract, so a package on the old namespace cannot see one on the new namespace — upgrade every installed `@vanillagreen` Pi extension together rather than one at a time.
- Project-root detection recognizes `.kendex-lock.json` instead of `.vstack-lock.json`.
- Repository, homepage, issue-tracker, and README asset URLs now point at `vanillagreencom/kendex`.

### 1.6.3

- Documentation only, no runtime change. This version ships what landed on main after 1.6.2 was published: the packaged README trimmed to the consumer contract — what the extension does, its tools, settings, and setup — with contributor-facing internals moved to the unpublished `DEVELOPMENT.md` (#1473). Published so the npm and pi.dev gallery pages carry the current copy; `extensions/` and `scripts/` are byte-identical to 1.6.2.

### 1.6.2

- Baseline: changelog introduced at this version. Consumer-impacting changes — behavior deltas, new/renamed/removed exports, settings and config changes, protocol/audit-shape changes — are recorded here from this version forward.
