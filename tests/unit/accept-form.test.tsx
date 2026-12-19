// @vitest-environment jsdom
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { acceptInvite } from "@/app/auth/invite/actions"
import { AcceptForm } from "@/app/auth/invite/accept-form"

vi.mock("@/app/auth/invite/actions", () => ({
  acceptInvite: vi.fn(),
}))

const acceptMock = vi.mocked(acceptInvite)

describe("AcceptForm", () => {
  beforeEach(() => {
    acceptMock.mockReset()
  })

  it("ticks the length rule once the password is long enough", async () => {
    const user = userEvent.setup()
    render(<AcceptForm invitationId="inv-1" token="tok" />)
    const rule = screen.getByText("At least 12 characters").closest("li")!

    await user.type(screen.getByLabelText("Create a password"), "short")
    expect(rule).toHaveClass("text-muted-foreground")

    await user.type(screen.getByLabelText("Create a password"), "-but-longer")
    expect(rule).toHaveClass("text-success-fg")
  })

  it("sends the name, password, invitation and token", async () => {
    acceptMock.mockResolvedValue({})
    const user = userEvent.setup()
    render(<AcceptForm invitationId="inv-1" token="tok-123" />)

    await user.type(screen.getByLabelText("Your name"), "Sam Okafor")
    await user.type(screen.getByLabelText("Create a password"), "loans-for-spring")
    await user.click(screen.getByRole("button", { name: "Create account" }))

    const formData = acceptMock.mock.calls[0][1]
    expect(Object.fromEntries(formData)).toEqual({
      invitation: "inv-1",
      token: "tok-123",
      name: "Sam Okafor",
      password: "loans-for-spring",
    })
  })

  it("explains an expired link and offers no form", async () => {
    acceptMock.mockResolvedValue({ error: "expired" })
    const user = userEvent.setup()
    render(<AcceptForm invitationId="inv-1" token="tok" />)

    await user.type(screen.getByLabelText("Your name"), "Sam")
    await user.type(screen.getByLabelText("Create a password"), "loans-for-spring")
    await user.click(screen.getByRole("button", { name: "Create account" }))

    expect(await screen.findByText("This invite link no longer works")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Create account" })).not.toBeInTheDocument()
  })
})
