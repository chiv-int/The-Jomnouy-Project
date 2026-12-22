import type { Locator, Page } from '@playwright/test'
import { expect } from '@playwright/test'

export class PostDetailPage {
  constructor(private readonly page: Page) {}

  async goto(postId: number) {
    await this.page.goto(`/posts/${postId}`)
    await expect(this.page.getByRole('heading', { level: 1 })).toBeVisible()
  }

  async openOptionsMenu(): Promise<Locator> {
    await this.page.getByRole('button', { name: 'Post options' }).click()
    const menu = this.page.getByRole('menu')
    await expect(menu).toBeVisible()
    return menu
  }

  async openReportDialog(): Promise<Locator> {
    const menu = await this.openOptionsMenu()
    await menu.getByRole('menuitem', { name: 'Report' }).click()
    const dialog = this.page.getByRole('dialog', { name: 'Report post' })
    await expect(dialog).toBeVisible()
    return dialog
  }

  async openEditDialog(): Promise<Locator> {
    const menu = await this.openOptionsMenu()
    await menu.getByRole('menuitem', { name: 'Edit' }).click()
    const dialog = this.page.getByRole('dialog', { name: 'Edit post' })
    await expect(dialog).toBeVisible()
    return dialog
  }

  async openDeleteDialog(): Promise<Locator> {
    const menu = await this.openOptionsMenu()
    await menu.getByRole('menuitem', { name: 'Delete' }).click()
    const dialog = this.page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    return dialog
  }
}
