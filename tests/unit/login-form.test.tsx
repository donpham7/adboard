// @vitest-environment jsdom
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { signIn } from "@/app/login/actions"
import { LoginForm } from "@/app/login/login-form"

vi.mock("@/app/login/actions", () => ({
  signIn: vi.fn(),
}))

const signInMock = vi.mocked(signIn)

async function submit(email: string, password: string) {
  const user = userEvent.setup()
  await user.type(screen.getByLabelText("Work email"), email)
  await user.type(screen.getByLabelText("Password"), password)
  await user.click(screen.getByRole("button", { name: "Sign in" }))
}

describe("LoginForm", () => {
  beforeEach(() => {
    signInMock.mockReset()
  })

  it("submits the credentials and the requested destination", async () => {
    signInMock.mockResolvedValue({ error: null, email: "" })
    render(<LoginForm next="/queue" />)

    await submit("reviewer@clearpath.test", "correct horse battery")

    expect(signInMock).toHaveBeenCalledTimes(1)
    const formData = signInMock.mock.calls[0][1]
    expect(formData.get("email")).toBe("reviewer@clearpath.test")
    expect(formData.get("password")).toBe("correct horse battery")
    expect(formData.get("next")).toBe("/queue")
  })

  it("says the email and password don't match without saying which", async () => {
    signInMock.mockResolvedValue({ error: "credentials", email: "reviewer@clearpath.test" })
    render(<LoginForm />)

    await submit("reviewer@clearpath.test", "wrong")

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "That email and password don’t match"
    )
    expect(screen.getByLabelText("Password")).toHaveAttribute("aria-invalid", "true")
    expect(screen.getByLabelText("Work email")).toHaveValue("reviewer@clearpath.test")
  })

  it("asks people to wait after too many attempts", async () => {
    signInMock.mockResolvedValue({ error: "rate_limited", email: "a@b.test" })
    render(<LoginForm />)

    await submit("a@b.test", "whatever")

    const alert = await screen.findByRole("alert")
    expect(alert).toHaveTextContent("Too many attempts")
    expect(alert).toHaveTextContent("Wait a few minutes and try again.")
  })

  it("explains when an account has no access", () => {
    render(<LoginForm notice="no-access" />)
    expect(screen.getByRole("status")).toHaveTextContent("This account doesn’t have access")
  })

  it("shows or hides the password", async () => {
    const user = userEvent.setup()
    render(<LoginForm />)
    const password = screen.getByLabelText("Password")
    expect(password).toHaveAttribute("type", "password")

    await user.click(screen.getByRole("button", { name: "Show password" }))
    expect(password).toHaveAttribute("type", "text")

    await user.click(screen.getByRole("button", { name: "Hide password" }))
    expect(password).toHaveAttribute("type", "password")
  })
})
