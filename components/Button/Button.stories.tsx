import type { Meta, StoryObj } from '@storybook/react-vite';
import { Button } from './Button';

const meta = {
  title: 'Components/Button',
  component: Button,
  args: { children: 'Save changes', variant: 'primary', size: 'md' },
  argTypes: {
    variant: { control: 'inline-radio', options: ['primary', 'secondary', 'ghost'] },
    size: { control: 'inline-radio', options: ['sm', 'md', 'lg'] },
  },
} satisfies Meta<typeof Button>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Primary: Story = {};
export const Secondary: Story = { args: { variant: 'secondary', children: 'Cancel' } };
export const Ghost: Story = { args: { variant: 'ghost', children: 'Skip for now' } };
export const Disabled: Story = { args: { disabled: true } };

const row = { display: 'flex', gap: 'var(--spacing-400)', alignItems: 'center' } as const;
const grid = { display: 'grid', gap: 'var(--spacing-400)' } as const;

/** Every variant in every size, at rest and disabled. Hover and pressed are shown by interacting. */
export const Matrix: Story = {
  render: () => (
    <div style={grid}>
      {(['primary', 'secondary', 'ghost'] as const).map(variant => (
        <div key={variant} style={row}>
          {(['sm', 'md', 'lg'] as const).map(size => (
            <Button key={size} variant={variant} size={size}>
              {variant} {size}
            </Button>
          ))}
          <Button variant={variant} disabled>
            disabled
          </Button>
        </div>
      ))}
    </div>
  ),
};

/** asChild renders a link with button styling, for navigation that should look like an action. */
export const AsLink: Story = {
  render: args => (
    <Button {...args} asChild>
      <a href="#pricing">See pricing</a>
    </Button>
  ),
};
