## auth401-scenarios.mjs 的场景（模型服务拒绝 API Key，#1197）

场景在 `scripts/redesign/auth401-scenarios.mjs`。

| 名称 | 检查 | 截图停在 | 对应 |
|---|---|---|---|
| `auth401-draft` | 假服务对第一次对话请求（短细纲）回 HTTP 401（响应体仿硅基流动的 Invalid token）：从蓝图点「写第 3 章」，运行侧页「上一次运行」卡片说明模型服务拒绝了 API Key、可能原因含账户余额不足，并指向「设置」的「AI 模型」，不显示响应正文；对话请求只发一次，不自动重发（`auth401-draft`） | 蓝图（中文） | #1197 |
| `auth403-fix-key` | 夹具模型存一个错 Key，假服务对带错 Key 的第一次对话请求（短细纲）回 HTTP 403：卡片同上，只发一次（`auth403-fix-key-rejected`）；改回正确 Key 后再点「写第 3 章」，短细纲与正文各发一次，正文写出（`auth403-fix-key-written`） | 蓝图、正文（中文） | #1197 |
| `real-auth401-invalid-key` | 需要 `--real-model`。场景自己装一个固定的无效 Key，不用环境里的 `SILICONFLOW_API_KEY`：硅基流动对第一次对话请求只回一次 401，卡片显示同一条密钥说明。场景结果只记状态码与文案；驱动统一的 `modelRequestSummary` 仍带遮蔽后的响应头和响应体开头（`real-auth401-invalid-key`） | 蓝图（中文） | #1197 |
