import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Patch,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { UsersService } from './users.service.js';
import { ListUsersQuery } from './dto/list-users.query.js';
import { ListBannedUsersQuery } from './dto/list-banned-users.query.js';
import { UpdateMeDto } from './dto/update-me.dto.js';
import { ChangePasswordDto } from './dto/change-password.dto.js';
import { UsernameAvailableQuery } from './dto/username-available.query.js';
import { BanUserDto } from './dto/ban-user.dto.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { Roles, RolesGuard } from '../auth/roles.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import type { AuthUser } from '../auth/auth-user.js';

@ApiTags('users')
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  // Account settings & moderator routes MUST be declared before ":id" so ParseIntPipe does not treat them as ids.
  @Get('me')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  getMe(@CurrentUser() user: AuthUser) {
    return this.usersService.getMe(user.id);
  }

  @Patch('me')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  updateMe(@CurrentUser() user: AuthUser, @Body() dto: UpdateMeDto) {
    return this.usersService.updateMe(user.id, dto);
  }

  @Patch('me/password')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.NO_CONTENT)
  async changePassword(
    @CurrentUser() user: AuthUser,
    @Body() dto: ChangePasswordDto,
  ) {
    await this.usersService.changePassword(user.id, dto);
  }

  @Get('username-available')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  usernameAvailable(
    @CurrentUser() user: AuthUser,
    @Query() query: UsernameAvailableQuery,
  ) {
    return this.usersService.isUsernameAvailable(user.id, query.username);
  }

  @Get('banned')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(['moderator'])
  findBanned(@Query() query: ListBannedUsersQuery) {
    return this.usersService.findBanned(query);
  }

  @Patch(':id/ban')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(['moderator'])
  banUser(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: BanUserDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.usersService.banUser(id, dto.reason, user.id);
  }

  @Patch(':id/unban')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(['moderator'])
  unbanUser(@Param('id', ParseIntPipe) id: number) {
    return this.usersService.unbanUser(id);
  }

  @Get()
  findAll(@Query() query: ListUsersQuery) {
    return this.usersService.findAll(query);
  }

  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.usersService.findOne(id);
  }
}
