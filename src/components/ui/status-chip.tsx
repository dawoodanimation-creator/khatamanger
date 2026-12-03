import { Badge, type BadgeProps } from './badge';

export function StatusChip({
  label,
  tone = 'secondary',
}: {
  label: string;
  tone?: BadgeProps['variant'];
}) {
  return <Badge variant={tone}>{label}</Badge>;
}
