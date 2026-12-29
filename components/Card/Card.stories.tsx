import type { Meta, StoryObj } from '@storybook/react-vite';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from './Card';
import { Button } from '../Button/Button';
import { Input } from '../Input/Input';

const meta = {
  title: 'Components/Card',
  component: Card,
  decorators: [Story => <div style={{ maxWidth: '24rem' }}>{Story()}</div>],
} satisfies Meta<typeof Card>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: () => (
    <Card>
      <CardHeader>
        <CardTitle>Team plan</CardTitle>
        <CardDescription>For groups that share projects.</CardDescription>
      </CardHeader>
      <CardContent>Unlimited projects, shared libraries and admin controls.</CardContent>
      <CardFooter>
        <Button>Upgrade</Button>
        <Button variant="ghost">Compare plans</Button>
      </CardFooter>
    </Card>
  ),
};

export const HeaderOnly: Story = {
  render: () => (
    <Card>
      <CardHeader>
        <CardTitle>Storage</CardTitle>
        <CardDescription>4.2 GB of 10 GB used.</CardDescription>
      </CardHeader>
    </Card>
  ),
};

export const WithForm: Story = {
  render: () => (
    <Card>
      <CardHeader>
        <CardTitle>Invite a colleague</CardTitle>
        <CardDescription>They get access to every project in this workspace.</CardDescription>
      </CardHeader>
      <CardContent>
        <Input label="Email" placeholder="name@company.com" />
      </CardContent>
      <CardFooter>
        <Button>Send invite</Button>
        <Button variant="secondary">Cancel</Button>
      </CardFooter>
    </Card>
  ),
};
