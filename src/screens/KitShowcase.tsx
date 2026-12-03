import { useState } from 'react';
import {
  ActionBar,
  AmountInput,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Checkbox,
  Combobox,
  DatePicker,
  EmptyState,
  FilterChip,
  FormField,
  Input,
  ListRow,
  PageContainer,
  PageHeader,
  SegmentedControl,
  Separator,
  Skeleton,
  StatCard,
  StatusChip,
  Stepper,
  Switch,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Textarea,
  ToastBanner,
} from '@/components/ui';

export function KitShowcase() {
  const [seg, setSeg] = useState<'a' | 'b'>('a');
  const [qty, setQty] = useState(2);
  const [checked, setChecked] = useState(true);
  const [combo, setCombo] = useState('cash');

  return (
    <PageContainer className="tw-space-y-4">
      <PageHeader title="UI Kit Showcase (/__kit)" subtitle="EN / UR · Light / Dark" />
      <div className="tw-flex tw-flex-wrap tw-gap-2">
        <Button>Primary</Button>
        <Button variant="secondary">Secondary</Button>
        <Button variant="destructive">Destructive</Button>
        <Button variant="outline">Outline</Button>
        <Button variant="ghost">Ghost</Button>
      </div>
      <div className="tw-flex tw-flex-wrap tw-gap-2">
        <Badge>Default</Badge>
        <StatusChip label="Paid" tone="secondary" />
        <FilterChip active count={12}>All</FilterChip>
        <FilterChip count={3}>Overdue</FilterChip>
      </div>
      <div className="tw-grid tw-grid-cols-2 tw-gap-3">
        <StatCard label="To receive" value="Rs 77,300" meta="7 overdue" />
        <StatCard label="Today sales" value="Rs 14,500" meta="9 bills" />
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Form Controls</CardTitle>
        </CardHeader>
        <CardContent className="tw-space-y-3">
          <FormField label="Customer Name" htmlFor="kit-name">
            <Input id="kit-name" placeholder="Ali Khan" />
          </FormField>
          <FormField label="Amount" htmlFor="kit-amt">
            <AmountInput id="kit-amt" placeholder="0" />
          </FormField>
          <FormField label="Date" htmlFor="kit-date">
            <DatePicker id="kit-date" defaultValue="2026-12-03" />
          </FormField>
          <FormField label="Notes" htmlFor="kit-notes">
            <Textarea id="kit-notes" placeholder="Optional note" />
          </FormField>
          <Combobox
            ariaLabel="Payment method"
            value={combo}
            onChange={setCombo}
            options={[
              { value: 'cash', label: 'Cash' },
              { value: 'jazzcash', label: 'JazzCash' },
              { value: 'easypaisa', label: 'EasyPaisa' },
            ]}
          />
          <SegmentedControl
            value={seg}
            onChange={setSeg}
            options={[
              { value: 'a', label: 'tw-Paisa tw-Aaya' },
              { value: 'b', label: 'tw-Paisa tw-Gaya' },
            ]}
          />
          <div className="tw-flex tw-items-center tw-gap-4">
            <Checkbox checked={checked} onCheckedChange={v => setChecked(Boolean(v))} aria-label="Agree" />
            <Switch checked={checked} onCheckedChange={v => setChecked(Boolean(v))} aria-label="Toggle" />
            <Stepper value={qty} onChange={setQty} />
          </div>
        </CardContent>
      </Card>
      <Tabs defaultValue="t1">
        <TabsList>
          <TabsTrigger value="t1">Tab 1</TabsTrigger>
          <TabsTrigger value="t2">Tab 2</TabsTrigger>
        </TabsList>
        <TabsContent value="t1">
          <ListRow title="Tariq Mahmood" subtitle="Wholesale" trailing="Rs 12,400" />
        </TabsContent>
        <TabsContent value="t2">
          <EmptyState title="No items" description="Add your first item" />
        </TabsContent>
      </Tabs>
      <Separator />
      <Skeleton className="tw-h-10 tw-w-full" />
      <ToastBanner message="Saved entry" onUndo={() => {}} onDismiss={() => {}} />
      <ActionBar>
        <Button className="tw-flex-1">Complete Sale · Rs 4,500</Button>
      </ActionBar>
    </PageContainer>
  );
}
