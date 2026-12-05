# Kestrel · Quick Switch 渲染审计

- 结果：**通过** — 64/64 项通过，0 项未达标，0 项读不到
- 基准：`docs/design` × fluent / apple / material / ant（设计视口 560×330；应用视口 560×330）
- 设置来源：`--fixture` 强制用 `e2e/fixtures/settings.ci.json`（CI 分支）
- 生成时间：2026-12-05T05:09:17.246Z

| 皮肤 | 元素 | 项 | 应用值 | 设计值 | 差值 | 容差 | 结论 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| fluent | box | w | 560 | 560 | 0 | 2 | PASS |
| fluent | box | h | 266 | 266 | 0 | 2 | PASS |
| fluent | bar | h | 48 | 48 | 0 | 2 | PASS |
| fluent | group | h | 32 | 32 | 0 | 2 | PASS |
| fluent | row | h | 40 | 40 | 0 | 2 | PASS |
| fluent | row | x | 1 | 1 | 0 | 2 | PASS |
| fluent | row | w | 558 | 558 | 0 | 2 | PASS |
| fluent | foot | h | 32 | 32 | 0 | 2 | PASS |
| fluent | icon | w | 16 | 16 | 0 | 2 | PASS |
| fluent | icon | h | 16 | 16 | 0 | 2 | PASS |
| fluent | name | font | 14 | 14 | 0 | 0.1 | PASS |
| fluent | group | font | 10.5 | 10.5 | 0 | 0.1 | PASS |
| fluent | foot | font | 10.5 | 10.5 | 0 | 0.1 | PASS |
| fluent | box | radius | 8 | 8 | 0 | 0.5 | PASS |
| fluent | row | radius | 4 | 4 | 0 | 0.5 | PASS |
| fluent | selected | bg | rgb(241,245,253) | rgb(241,245,253) | 0 | 2 | PASS |
| apple | box | w | 560 | 560 | 0 | 2 | PASS |
| apple | box | h | 260 | 260 | 0 | 2 | PASS |
| apple | bar | h | 58 | 58 | 0 | 2 | PASS |
| apple | group | h | 24 | 24 | 0 | 2 | PASS |
| apple | row | h | 40 | 40 | 0 | 2 | PASS |
| apple | row | x | 7 | 7 | 0 | 2 | PASS |
| apple | row | w | 546 | 546 | 0 | 2 | PASS |
| apple | foot | h | 32 | 32 | 0 | 2 | PASS |
| apple | icon | w | 18 | 18 | 0 | 2 | PASS |
| apple | icon | h | 18 | 18 | 0 | 2 | PASS |
| apple | name | font | 15 | 15 | 0 | 0.1 | PASS |
| apple | group | font | 11 | 11 | 0 | 0.1 | PASS |
| apple | foot | font | 11 | 11 | 0 | 0.1 | PASS |
| apple | box | radius | 14 | 14 | 0 | 0.5 | PASS |
| apple | row | radius | 8 | 8 | 0 | 0.5 | PASS |
| apple | selected | bg | rgb(232,232,232) | rgb(232,232,232) | 0 | 2 | PASS |
| material | box | w | 560 | 560 | 0 | 2 | PASS |
| material | box | h | 368 | 368 | 0 | 2 | PASS |
| material | bar | h | 44 | 44 | 0 | 2 | PASS |
| material | group | h | 56 | 56 | 0 | 2 | PASS |
| material | row | h | 56 | 56 | 0 | 2 | PASS |
| material | row | x | 8 | 8 | 0 | 2 | PASS |
| material | row | w | 544 | 544 | 0 | 2 | PASS |
| material | foot | h | 34 | 34 | 0 | 2 | PASS |
| material | icon | w | 20 | 20 | 0 | 2 | PASS |
| material | icon | h | 20 | 20 | 0 | 2 | PASS |
| material | name | font | 16 | 16 | 0 | 0.1 | PASS |
| material | group | font | 10.5 | 10.5 | 0 | 0.1 | PASS |
| material | foot | font | 10.5 | 10.5 | 0 | 0.1 | PASS |
| material | box | radius | 20 | 20 | 0 | 0.5 | PASS |
| material | row | radius | 100 | 100 | 0 | 0.5 | PASS |
| material | selected | bg | rgb(230,236,252) | rgb(230,236,252) | 0 | 2 | PASS |
| ant | box | w | 560 | 560 | 0 | 2 | PASS |
| ant | box | h | 268 | 268 | 0 | 2 | PASS |
| ant | bar | h | 32 | 32 | 0 | 2 | PASS |
| ant | group | h | 32 | 32 | 0 | 2 | PASS |
| ant | row | h | 40 | 40 | 0 | 2 | PASS |
| ant | row | x | 1 | 1 | 0 | 2 | PASS |
| ant | row | w | 558 | 558 | 0 | 2 | PASS |
| ant | foot | h | 30 | 30 | 0 | 2 | PASS |
| ant | icon | w | 16 | 16 | 0 | 2 | PASS |
| ant | icon | h | 16 | 16 | 0 | 2 | PASS |
| ant | name | font | 14 | 14 | 0 | 0.1 | PASS |
| ant | group | font | 10 | 10 | 0 | 0.1 | PASS |
| ant | foot | font | 10.5 | 10.5 | 0 | 0.1 | PASS |
| ant | box | radius | 8 | 8 | 0 | 0.5 | PASS |
| ant | row | radius | 0 | 0 | 0 | 0.5 | PASS |
| ant | selected | bg | rgb(241,245,253) | rgb(241,245,253) | 0 | 2 | PASS |

## 允许例外

见 `design/DEVIATIONS.md`；未列入的差异一律按未达标处理。
