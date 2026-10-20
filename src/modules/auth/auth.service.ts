import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import { Repository } from 'typeorm';
import {
  ChangePasswordDto,
  LoginDto,
  RegisterDto,
  UpdateProfileDto,
} from './dto/auth.dto';
import { UserEntity, UserStatus } from './entities/user.entity';
import { JwtPayload } from './auth.types';

const BCRYPT_ROUNDS = 12;

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(UserEntity)
    private readonly userRepository: Repository<UserEntity>,
    private readonly jwtService: JwtService,
  ) {}

  hashPassword(password: string): Promise<string> {
    return bcrypt.hash(password, BCRYPT_ROUNDS);
  }

  async register(dto: RegisterDto) {
    const user = await this.createUser(dto);
    return this.issueToken(user);
  }

  /** Also used by StaffService when an owner creates a staff account. */
  async createUser(dto: RegisterDto): Promise<UserEntity> {
    const email = dto.email.toLowerCase();
    if (await this.userRepository.existsBy({ email })) {
      throw new ConflictException('Email đã được sử dụng');
    }
    const user = await this.userRepository.save(
      this.userRepository.create({
        name: dto.name,
        email,
        passwordHash: await this.hashPassword(dto.password),
      }),
    );
    return this.findById(user.id);
  }

  async login(dto: LoginDto) {
    const user = await this.userRepository.findOne({
      where: { email: dto.email.toLowerCase() },
      select: ['id', 'name', 'email', 'avatarUrl', 'status', 'passwordHash'],
    });
    if (
      !user ||
      user.status !== UserStatus.ACTIVE ||
      !(await bcrypt.compare(dto.password, user.passwordHash))
    ) {
      throw new UnauthorizedException('Email hoặc mật khẩu không đúng');
    }
    return this.issueToken(await this.findById(user.id));
  }

  async findById(id: number): Promise<UserEntity> {
    const user = await this.userRepository.findOneBy({ id });
    if (!user) throw new NotFoundException('Không tìm thấy người dùng');
    return user;
  }

  findByEmail(email: string): Promise<UserEntity | null> {
    return this.userRepository.findOneBy({ email: email.toLowerCase() });
  }

  async getProfile(userId: number) {
    return this.userRepository.findOne({
      where: { id: userId },
      relations: { memberships: { restaurant: true } },
    });
  }

  async updateProfile(userId: number, dto: UpdateProfileDto) {
    await this.findById(userId);
    await this.userRepository.update(userId, dto);
    return this.findById(userId);
  }

  async changePassword(userId: number, dto: ChangePasswordDto) {
    const user = await this.userRepository.findOne({
      where: { id: userId },
      select: ['id', 'passwordHash'],
    });
    if (
      !user ||
      !(await bcrypt.compare(dto.currentPassword, user.passwordHash))
    ) {
      throw new UnauthorizedException('Mật khẩu hiện tại không đúng');
    }
    await this.userRepository.update(userId, {
      passwordHash: await this.hashPassword(dto.newPassword),
    });
    return { success: true };
  }

  private async issueToken(user: UserEntity) {
    const payload: JwtPayload = { sub: user.id, email: user.email };
    return {
      accessToken: await this.jwtService.signAsync(payload),
      user,
    };
  }
}
