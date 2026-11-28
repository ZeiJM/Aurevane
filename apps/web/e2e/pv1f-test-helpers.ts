import { createClient } from '@supabase/supabase-js'
import { expect, type Page } from '@playwright/test'

function createTestAuthAdminClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const secretKey = process.env.SUPABASE_SECRET_KEY

  if (!supabaseUrl || !secretKey) {
    throw new Error(
      'Local Supabase admin credentials are required for authenticated browser tests.',
    )
  }

  return createClient(supabaseUrl, secretKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  })
}

async function confirmTestAccountEmail(email: string): Promise<void> {
  const supabase = createTestAuthAdminClient()
  const { data, error } = await supabase.auth.admin.listUsers({
    page: 1,
    perPage: 1000,
  })

  if (error) throw error

  const normalizedEmail = email.trim().toLowerCase()
  const user = data.users.find((candidate) => candidate.email?.toLowerCase() === normalizedEmail)
  if (!user) throw new Error('The browser-test account was not created in local Supabase.')

  const { error: confirmError } = await supabase.auth.admin.updateUserById(user.id, {
    email_confirm: true,
  })

  if (confirmError) throw confirmError
}

async function signInExistingAccount(input: {
  page: Page
  email: string
  password: string
}): Promise<void> {
  const { page, email, password } = input

  await page.goto('/')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Enter AUREVANE' }).click()

  await expect(page).toHaveURL(/\/game$/)
  await expect(page.getByRole('heading', { name: 'Choose your character' })).toBeVisible()
}

export async function allocateCreationPoints(page: Page): Promise<void> {
  const creation = page.getByTestId('character-creation')
  for (const attribute of ['might', 'might', 'vitality', 'vitality', 'resolve']) {
    await creation.getByRole('button', { name: `Increase ${attribute} bonus` }).click()
  }
}

async function createCharacterAfterSignIn(input: {
  page: Page
  characterName: string
}): Promise<void> {
  const { page, characterName } = input

  await page.getByRole('link', { name: 'Create Character' }).first().click()
  await expect(page).toHaveURL(/\/game\/create\/0$/)
  await expect(page.getByTestId('character-creation')).toBeVisible()

  await page.getByLabel('Character name').fill(characterName)
  await page.getByRole('button', { name: 'Choose your discipline' }).click()

  await expect(page.getByTestId('creation-discipline-workspace')).toBeVisible({ timeout: 15_000 })
  const reviewCharacter = page.getByRole('button', { name: 'Review character' })
  await expect(reviewCharacter).toBeVisible({ timeout: 15_000 })
  await allocateCreationPoints(page)
  await expect(reviewCharacter).toBeEnabled()

  await reviewCharacter.click()
  await page.getByRole('button', { name: 'Create character' }).click()

  await expect(page).toHaveURL(/\/game\/haven$/)
  await expect(page.getByRole('heading', { name: /^Welcome home,/ })).toBeVisible()
  await page.goto('/game/character')
  await expect(page.locator('[data-profile-workspace]').filter({ visible: true })).toBeVisible()
  const account = page.getByRole('button', { name: 'Account', exact: true })
  await expect(account).toHaveAttribute('data-portrait-trigger', 'true')
  await account.click()
  const identity = page
    .getByRole('menu', { name: 'Account menu' })
    .getByTestId('character-rail-profile')
  await expect(identity).toBeVisible()
  await expect(identity).toContainText(characterName)
  await page.keyboard.press('Escape')
  await expect(account).toHaveAttribute('aria-expanded', 'false')
}

export async function createVerifiedAccountAndSignIn(input: {
  page: Page
  email: string
  password: string
}): Promise<void> {
  const { page, email, password } = input

  await page.goto('/')
  await page.getByRole('button', { name: 'Create account' }).click()
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Create account', exact: true }).last().click()

  await expect(page).toHaveURL(/\/$/)
  await expect(page.getByTestId('account-message')).toHaveText(
    'Account created. Check your email for a confirmation link before signing in.',
  )
  await expect(page.getByTestId('account-message')).toHaveAttribute('data-tone', 'neutral')

  await confirmTestAccountEmail(email)
  await signInExistingAccount({ page, email, password })
}

export async function createAccountAndEnterCharacter(input: {
  page: Page
  email: string
  password: string
  characterName: string
}): Promise<void> {
  const { page, email, password, characterName } = input

  await createVerifiedAccountAndSignIn({ page, email, password })
  await createCharacterAfterSignIn({ page, characterName })
}

export async function provisionAccountAndEnterCharacter(input: {
  page: Page
  email: string
  password: string
  characterName: string
}): Promise<{ userId: string }> {
  const { page, email, password, characterName } = input
  const supabase = createTestAuthAdminClient()
  const { data, error } = await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  })

  if (error) throw error
  if (!data.user?.id) throw new Error('Local Supabase did not return a created user ID.')

  await signInExistingAccount({ page, email, password })
  await createCharacterAfterSignIn({ page, characterName })
  return { userId: data.user.id }
}

export async function signOutFromAccountMenu(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Account', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Sign out' }).click()
  await expect(page).toHaveURL(/\/$/)
}

export async function openOfflineTraining(page: Page): Promise<void> {
  await page
    .getByRole('navigation', { name: 'Primary game navigation', exact: true })
    .getByRole('link', { name: /Training/ })
    .click()
  await expect(page).toHaveURL(/\/game\/training$/)
  await expect(page.getByRole('heading', { name: 'Passive Training' })).toBeVisible()
}
