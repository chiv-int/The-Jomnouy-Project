import { expect, test } from '../fixtures.js'
import { ACCOUNTS, STATE } from '../test-env.js'

test.describe('settings profile rules', () => {
  test.use({ storageState: STATE.memberB })

  test('taken username shows 409 error and keeps input; duplicate display name saves fine', async ({
    page,
    memberBApi,
  }) => {
    try {
      await page.goto('/settings')
      const profileSection = page.getByRole('region', { name: 'Profile' })
      await expect(profileSection).toBeVisible()

      const usernameInput = profileSection.getByLabel('Username')
      const displayNameInput = profileSection.getByLabel('Display name')
      const saveBtn = profileSection.getByRole('button', { name: 'Save' })

      // Taken username (Member A's username "dara") -> shows error and keeps typed text
      await usernameInput.fill(ACCOUNTS.member.username)
      await saveBtn.click()
      await expect(
        profileSection.getByText('That username is already taken.'),
      ).toBeVisible()
      await expect(usernameInput).toHaveValue(ACCOUNTS.member.username)

      // Restore own username, then save a duplicate display name ("Dara") -> succeeds
      await usernameInput.fill(ACCOUNTS.memberB.username)
      await displayNameInput.fill(ACCOUNTS.member.displayName)
      await saveBtn.click()
      await expect(profileSection.getByRole('status')).toContainText('Saved.')
      await expect(displayNameInput).toHaveValue(ACCOUNTS.member.displayName)
    } finally {
      // Restore Member B's original seeded display name so repeated runs stay clean
      await memberBApi
        .patch('/users/me', {
          displayName: ACCOUNTS.memberB.displayName,
          username: ACCOUNTS.memberB.username,
        })
        .catch(() => undefined)
    }
  })
})
