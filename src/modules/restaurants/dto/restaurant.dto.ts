import { PartialType } from '@nestjs/swagger';
import {
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { RestaurantStatus } from '../entities/restaurant.entity';
import {
  MemberStatus,
  RestaurantRole,
} from '../entities/restaurant-user.entity';

export class CreateRestaurantDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  name: string;

  /** Auto-generated from name when omitted. */
  @IsOptional()
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, {
    message: 'slug chỉ gồm chữ thường, số và dấu gạch ngang',
  })
  slug?: string;

  @IsOptional()
  @IsUrl({ require_tld: false })
  logoUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  phone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  address?: string;
}

export class UpdateRestaurantDto extends PartialType(CreateRestaurantDto) {
  @IsOptional()
  @IsEnum(RestaurantStatus)
  status?: RestaurantStatus;
}

export class AddStaffDto {
  @IsEmail()
  email: string;

  /** Required only when the email has no account yet. */
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name?: string;

  /** Required only when the email has no account yet. */
  @IsOptional()
  @IsString()
  @MinLength(6)
  @MaxLength(72)
  password?: string;

  @IsOptional()
  @IsEnum(RestaurantRole)
  role?: RestaurantRole;
}

export class UpdateStaffDto {
  @IsOptional()
  @IsEnum(RestaurantRole)
  role?: RestaurantRole;

  @IsOptional()
  @IsEnum(MemberStatus)
  status?: MemberStatus;
}
