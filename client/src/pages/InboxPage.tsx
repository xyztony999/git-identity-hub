import React from "react";
import { Alert, Chip, List, ListItemButton, ListItemText, Stack, ToggleButton, ToggleButtonGroup, Typography } from "@mui/material";
import { Link as RouterLink } from "react-router-dom";
import { formatTime, SOURCES, sourceLabel } from "../labels";
import type { Mailbox, MessageSummary } from "../types";

function listHref(mailbox: Mailbox, source: string | null): string {
  const parts: string[] = [];
  if (mailbox === "junk") parts.push("mailbox=junk");
  if (source) parts.push(`source=${encodeURIComponent(source)}`);
  return parts.length ? `/?${parts.join("&")}` : "/";
}

export function InboxPage(props: {
  messages: MessageSummary[];
  source: string | null;
  mailbox: Mailbox;
  identityEmail: string;
}) {
  return (
    <Stack spacing={2}>
      <ToggleButtonGroup exclusive value={props.mailbox} aria-label="邮箱" size="small">
        <ToggleButton component={RouterLink} to={listHref("inbox", props.source)} value="inbox">
          收件箱
        </ToggleButton>
        <ToggleButton component={RouterLink} to={listHref("junk", props.source)} value="junk">
          垃圾
        </ToggleButton>
      </ToggleButtonGroup>
      <ToggleButtonGroup exclusive value={props.source ?? "all"} aria-label="分类" size="small">
        <ToggleButton component={RouterLink} to={listHref(props.mailbox, null)} value="all">
          全部
        </ToggleButton>
        {SOURCES.map((source) => (
          <ToggleButton key={source} component={RouterLink} to={listHref(props.mailbox, source)} value={source}>
            {sourceLabel(source)}
          </ToggleButton>
        ))}
      </ToggleButtonGroup>
      {props.messages.length === 0 ? (
        <Alert severity="info">
          {props.mailbox === "junk" ? (
            props.source ? (
              <>
                垃圾箱里没有「{sourceLabel(props.source)}」类记录。看
                <RouterLink to="/?mailbox=junk">全部垃圾</RouterLink>，或回
                <RouterLink to="/">收件箱</RouterLink>。
              </>
            ) : (
              <>
                垃圾箱是空的。在详情页标记或举报后，信会出现在这里。回
                <RouterLink to="/">收件箱</RouterLink>。
              </>
            )
          ) : props.source ? (
            <>
              没有「{sourceLabel(props.source)}」类记录。看<RouterLink to="/">全部</RouterLink>，或等下一封信。
            </>
          ) : (
            <>
              账册还是空的。把 GitHub、Gitee 和 npm 的公开邮箱设成 {props.identityEmail}。验证信和通知会记在这里。
            </>
          )}
        </Alert>
      ) : (
        <List disablePadding>
          {props.messages.map((row) => (
            <ListItemButton key={row.id} component={RouterLink} to={`/m/${row.id}`} divider>
              <ListItemText
                primary={row.subject || "无主题"}
                secondary={
                  <Stack direction="row" spacing={1} sx={{ mt: 0.5, alignItems: "center", flexWrap: "wrap" }}>
                    <Chip
                      size="small"
                      label={sourceLabel(row.source)}
                      color={row.source === "verify" || row.source === "untrusted" ? "primary" : "default"}
                      variant="outlined"
                    />
                    {row.spam ? <Chip size="small" label="垃圾" color="warning" variant="outlined" /> : null}
                    <Typography variant="caption" color="text.secondary" component="span">
                      {row.header_from || row.envelope_from || ""}
                    </Typography>
                    <Typography variant="caption" color="text.secondary" component="span">
                      {formatTime(row.received_at)}
                    </Typography>
                  </Stack>
                }
                slotProps={{ primary: { sx: { color: row.read ? "text.secondary" : "text.primary" } } }}
              />
            </ListItemButton>
          ))}
        </List>
      )}
    </Stack>
  );
}
