import type { Meta, StoryObj } from '@storybook/react-vite';
import { Input } from './Input';
import { Button } from '../Button/Button';

const meta = {
  title: 'Components/Input',
  component: Input,
  args: { label: 'Email', placeholder: 'name@company.com' },
  decorators: [Story => <div style={{ width: '20rem' }}>{Story()}</div>],
} satisfies Meta<typeof Input>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const WithDescription: Story = { args: { description: 'We only use it to send receipts.' } };
export const Filled: Story = { args: { defaultValue: 'rikard@example.com' } };
export const Invalid: Story = { args: { defaultValue: 'rikard@', error: 'Enter a complete email address.' } };
export const Disabled: Story = { args: { disabled: true, defaultValue: 'rikard@example.com' } };

/** An input next to an md button: same height, so they align. */
export const WithButton: Story = {
  render: args => (
    <div style={{ display: 'flex', gap: 'var(--spacing-200)', alignItems: 'flex-end' }}>
      <Input {...args} />
      <Button>Subscribe</Button>
    </div>
  ),
};
