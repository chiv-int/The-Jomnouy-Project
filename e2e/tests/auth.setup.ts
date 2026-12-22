import { expect, test as setup } from '@playwright/test'
import { LoginPage } from '../pages/LoginPage.js'
import { ACCOUNTS, STATE } from '../test-env.js'

setup('log in as member A and save state', async ({ page }) => {
  const login = new LoginPage(page)
  await login.goto()
  await login.logIn(ACCOUNTS.member.email, ACCOUNTS.member.password)
  await expect(page.getByRole('link', { name: '+ New post' })).toBeVisible()
  await page.context().storageState({ path: STATE.member })
})

setup('log in as member B and save state', async ({ page }) => {
  const login = new LoginPage(page)
  await login.goto()
  await login.logIn(ACCOUNTS.memberB.email, ACCOUNTS.memberB.password)
  await expect(page.getByRole('link', { name: '+ New post' })).toBeVisible()
  await page.context().storageState({ path: STATE.memberB })
})

setup('log in as moderator and save state', async ({ page }) => {
  const login = new LoginPage(page)
  await login.goto()
  await login.logIn(ACCOUNTS.moderator.email, ACCOUNTS.moderator.password)
  await expect(page.getByRole('link', { name: '+ New post' })).toBeVisible()
  await page.context().storageState({ path: STATE.moderator })
})
