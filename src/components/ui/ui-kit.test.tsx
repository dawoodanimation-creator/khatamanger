// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Textarea,
  ToastBanner,
} from './index';

function renderAllKit(dir: 'ltr' | 'rtl') {
  return render(
    <div dir={dir}>
      <PageContainer>
        <PageHeader title="Test Header" subtitle="Sub" />
        <Button>Save</Button>
        <Badge>New</Badge>
        <StatusChip label="Paid" />
        <FilterChip active count={3}>All</FilterChip>
        <StatCard label="Total" value="Rs 1,000" />
        <Card>
          <CardHeader><CardTitle>Card</CardTitle></CardHeader>
          <CardContent>
            <FormField label="Name" htmlFor="n">
              <Input id="n" />
            </FormField>
            <AmountInput aria-label="Amount" />
            <DatePicker aria-label="Date" />
            <Textarea aria-label="Note" />
            <Checkbox aria-label="Check" />
            <Switch aria-label="Switch" />
            <Stepper value={1} onChange={() => {}} />
            <SegmentedControl
              value="a"
              onChange={() => {}}
              options={[{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }]}
            />
          </CardContent>
        </Card>
        <ListRow title="Row" trailing="Rs 500" />
        <EmptyState title="Empty" />
        <Separator />
        <Skeleton className="h-4 w-full" />
        <Table>
          <TableHeader><TableRow><TableHead>Col</TableHead></TableRow></TableHeader>
          <TableBody><TableRow><TableCell>Val</TableCell></TableRow></TableBody>
        </Table>
        <ToastBanner message="Done" onUndo={() => {}} />
        <ActionBar><Button>Go</Button></ActionBar>
      </PageContainer>
    </div>
  );
}

describe('UI Kit components', () => {
  afterEach(() => cleanup());

  it('renders all kit primitives in LTR', () => {
    renderAllKit('ltr');
    expect(screen.getByText('Test Header')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Save' })).toBeTruthy();
  });

  it('renders all kit primitives in RTL', () => {
    const { container } = renderAllKit('rtl');
    expect(container.querySelector('[dir="rtl"]')).toBeTruthy();
    expect(screen.getByText('Rs 1,000')).toBeTruthy();
  });
});
