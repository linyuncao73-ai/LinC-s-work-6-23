# YOW Dispatch · NB

给 Neighbour Express（NB）后台用的排线网站：https://linyuncao73-ai.github.io/LinC-s-work-6-23/nb/

界面和功能从旧派单工具搬来（旧工具在 `claude/scheduling-system-improvements-pf3cni` 分支，这里不改它）。员工打开网址就能用，不需要任何账号。

## 每天怎么用
1. **粘贴今天的单量**：NB 或旧系统的表格框选复制进来。每条线有总数就够，认错的数在格子里改。也可以传 Excel、截图，或直接打数字。
2. **Editor**：点掉明天休息的司机，改派、剪单、Hold、粘中介反馈。
3. **NB 排单**：一条线一页，点「复制下一个」，去 NB 粘贴，再回来点下一个。
4. **Reports** 发群，**Print & Copy** 打印装车表，**☁** 存给同事。

## NB 和旧系统的差别
NB 把一条线从起点到终点排成一串号，再按号段切给司机，不按地区分。所以：
- `src/data/lines.json` 给每条线定好起点、终点和各区的先后，让号段尽量落在原来的分区里。由 `scripts/build-lines.py` 生成。
- 「按原区比例」更贴近原区，「均分」在 NB 里点一次就好。两种切法差不多的线默认均分。
- 粘过旧系统的表之后，各区比例会按那天的真实单数更新（只存在本机）。

## 和旧网站分开
- 本机存储全部用 `nb_` 开头；云端用 `nb-main`、`nb-roster`、`nb-pending`、`nb-day-日期` 四种行。
- 唯一碰到旧数据的地方：新网站还没存过名册时，读一次旧名册 `yow-roster`，只读不写。
- 发布只更新 `gh-pages` 的 `nb/` 文件夹。

## 开发
`npm ci`，`npm test`，`npm run build`。推到 `nb-dispatch` 分支自动发布。仓库是公开的，不要提交真实订单、地址、电话或任何 key。
