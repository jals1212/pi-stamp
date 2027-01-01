# 📮 pi-stamp

![pi-stamp: the time of each message in the top-right corner of its box](assets/preview.png)

The time of each message in [Pi](https://github.com/earendil-works/pi), in the top-right corner of its box, and
optionally who it is from.

```
                                              user · 14:32
 read a.txt and tell me what it says
                                             agent · 14:32
 I will read it.
                                              tool · 14:33
 read a.txt
```

The stamp uses a line that is already there and is blank, so messages keep their height. It is only drawn: the saved
session and what the model reads do not change.

## Install

```
pi install npm:pi-stamp
```

## Settings

`/stamp` opens the settings. As in Pi's own `/settings`, Enter or Space changes a value and saves it at once, typing
searches, and Esc closes.

| Setting | Values | Default |
| --- | --- | --- |
| Message time | `on`, `off` | `on` |
| Message origin | `on` shows who the message is from before its time, `off` | `off` |
| Clock | `24h` (`14:32`), `12h` (`2:32 PM`) | `24h` |
| Seconds | `on` (`14:32:07`), `off` | `off` |
| Other days | What a message from another day adds: `weekday` (`Fri 14:32`; the date after six days), `date` (`Sep 18 14:32`), `none` | `weekday` |
| Custom format | Your own format, used instead of the three settings above | none |

They are kept in `pi-stamp.json` in Pi's agent home (`~/.pi/agent` by default). Outside the interactive terminal, `/stamp`
only shows them. A file that is not valid JSON is left alone: the defaults apply, and changes last until Pi reloads or changes session.

### Custom format

| Token | Shows | Token | Shows |
| --- | --- | --- | --- |
| `%H` | hour, `00`–`23` | `%a` `%A` | `Fri`, `Friday` |
| `%I` `%l` | hour, `01`–`12`, `1`–`12` | `%d` | day, `01`–`31` |
| `%M` `%S` | minutes, seconds | `%m` `%b` `%B` | `09`, `Sep`, `September` |
| `%p` | `AM`, `PM` | `%Y` `%y` | `2026`, `26` |
| `%%` | `%` | | |

Any other text stays as written: `%d/%m %H.%M` shows `18/09 14.32`.

### Origins

| Origin | Message |
| --- | --- |
| `user` | What you wrote |
| `agent` | The agent's answer |
| `tool` | A tool call and its result |
| `bash` | A `!command` you ran |
| `skill` | An expanded skill |
| `summary` | A compaction or branch summary |
| `subagent`, `session` | Gentle Shell: a subagent's message or result, and a message from another session |
| `extension` | A message from any other extension |

## Which time is shown

- **User**: when the message was sent.
- **Agent**: when the answer began.
- **Tool**: when the agent finished asking for it. Until then, when the call appeared.
- **Bash**: when the command ended, the time Pi saves. While it runs, when it started.

Times are in your local time zone.

## Limits

- Pi has no hook to decorate its message boxes, so pi-stamp wraps the `render()` of the components Pi exports. A Pi
  release that changes them may hide the stamps; the messages stay as Pi draws them.
- A box without a blank first line, as some tools draw their own, has no stamp.
- With another extension that writes in the same corner, such as `pi-when`, only one of the two stamps is drawn.

## Development

```
npm install
npm test
pi -e .
```

Inspired by [pi-when](https://github.com/Awlaursen/pi-when) (the corner) and
[pi-timestamps](https://github.com/eengad/pi-timestamps) (telling messages apart).

MIT
