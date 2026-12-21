import { Body, Controller, Get, Patch, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { SanitizedUser } from '../auth/auth.service';
import { AuthenticatedUser, CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { UpdateNotificationPreferencesDto } from './dto/update-notification-preferences.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { UsersService } from './users.service';

@ApiTags('users')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('me')
  @ApiOperation({ summary: 'Get authenticated user profile' })
  @ApiResponse({ status: 200, description: 'User profile returned.' })
  async getMe(@CurrentUser() user: AuthenticatedUser): Promise<{ user: SanitizedUser }> {
    const profile = await this.usersService.getProfile(user.userId);
    return { user: profile };
  }

  @Patch('me')
  @ApiOperation({ summary: 'Update authenticated user username and email' })
  @ApiResponse({ status: 200, description: 'Profile updated.' })
  @ApiResponse({ status: 409, description: 'Email address is already in use.' })
  async updateMe(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateProfileDto,
  ): Promise<{ user: SanitizedUser }> {
    const profile = await this.usersService.updateProfile(user.userId, dto);
    return { user: profile };
  }

  @Patch('me/notification-preferences')
  @ApiOperation({ summary: 'Update authenticated user email reminder preferences' })
  @ApiResponse({ status: 200, description: 'Notification preferences updated.' })
  async updateNotificationPreferences(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateNotificationPreferencesDto,
  ): Promise<{ user: SanitizedUser }> {
    const profile = await this.usersService.updateNotificationPreferences(user.userId, dto);
    return { user: profile };
  }
}
