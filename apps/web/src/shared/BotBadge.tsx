import { Bot } from "lucide-react";

export function BotBadge() {
  return (
    <span className="controller-badge" title="确定性机器人" aria-label="确定性机器人">
      <Bot size={16} aria-hidden="true" />
    </span>
  );
}
