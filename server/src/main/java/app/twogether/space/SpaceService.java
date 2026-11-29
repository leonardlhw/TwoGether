package app.twogether.space;

import app.twogether.common.ApiException;
import app.twogether.common.Times;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.UUID;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Our one space and its two members: setting it up, joining with the invite code, signing in,
 * editing it, and leaving it.
 */
@Service
public class SpaceService {

    /** What the sign-in screen should offer: set up, join with a code, or sign in. */
    public enum State { NEW, WAITING_FOR_PARTNER, FULL }

    /** `displayName` is the short name shown in most places; `fullName` is for when it matters. */
    public record MemberView(UUID id, String displayName, String fullName, String nickname, LocalDate birthday, String gender) {}

    /** `leaveRequest`: someone asked to leave and is waiting for the other to approve, or null. */
    public record SpaceView(String name, LocalDate startDate, String inviteCode, List<MemberView> members, UUID me,
            LeaveRequests.LeaveRequest leaveRequest, String myUsername) {}

    private static final String USERNAME_RULE = "[a-z0-9._-]{3,40}";

    private final SpaceRepository spaces;
    private final MemberRepository members;
    private final PasswordEncoder passwords;
    private final LeaveRequests leaveRequests;
    /** Checked when a username does not exist, so a wrong username takes as long as a wrong password. */
    private final String dummyHash;

    public SpaceService(SpaceRepository spaces, MemberRepository members, PasswordEncoder passwords, LeaveRequests leaveRequests) {
        this.spaces = spaces;
        this.members = members;
        this.passwords = passwords;
        this.leaveRequests = leaveRequests;
        this.dummyHash = passwords.encode("not-a-real-password");
    }

    public State state() {
        int count = members.count();
        return count == 0 ? State.NEW : count == 1 ? State.WAITING_FOR_PARTNER : State.FULL;
    }

    @Transactional
    public Member setUp(String username, String password, String displayName, LocalDate startDate, String spaceName) {
        if (members.count() > 0) {
            throw ApiException.conflict("Our space is already set up. Sign in instead.");
        }
        OffsetDateTime now = Times.now();
        String name = spaceName == null || spaceName.isBlank() ? "Us" : spaceName.trim();
        try {
            spaces.insert(new OurSpace(name, startDate, InviteCodes.generate(), now));
        } catch (DuplicateKeyException e) {
            throw ApiException.conflict("Our space is already set up. Sign in instead.");
        }
        Member member = newMember(username, password, displayName, now);
        members.insert(member);
        return member;
    }

    @Transactional
    public Member join(String inviteCode, String username, String password, String displayName) {
        OurSpace space = spaces.findForUpdate()
                .orElseThrow(() -> ApiException.conflict("Nobody has set up our space yet."));
        if (space.inviteCode() == null || members.count() >= 2) {
            throw ApiException.conflict("Our space already has two members.");
        }
        if (!InviteCodes.matches(space.inviteCode(), inviteCode)) {
            throw ApiException.badRequest("That invite code is not right. Check it with your partner.");
        }
        Member member = newMember(username, password, displayName, Times.now());
        if (members.findByUsername(member.username()).isPresent()) {
            throw ApiException.conflict("That username is taken. Pick another one.");
        }
        members.insert(member);
        spaces.setInviteCode(null); // both of us are here: nobody else can join
        return member;
    }

    public Member signIn(String username, String password) {
        Member member = members.findByUsername(normalize(username)).orElse(null);
        boolean ok = passwords.matches(password, member == null ? dummyHash : member.passwordHash());
        if (member == null || !ok) {
            throw ApiException.unauthorized("Wrong username or password.");
        }
        return member;
    }

    public SpaceView view(UUID me) {
        OurSpace space = spaces.find().orElseThrow(() -> ApiException.notFound("Our space does not exist yet."));
        List<MemberView> people = members.findAll().stream()
                .map(m -> new MemberView(m.id(), m.shortName(), m.displayName(), m.nickname(), m.birthday(), m.gender()))
                .toList();
        // My own sign-in name only; my partner's is never sent to me.
        String myUsername = members.findById(me).map(Member::username).orElse(null);
        return new SpaceView(space.name(), space.startDate(), space.inviteCode(), people, me, leaveRequests.current().orElse(null), myUsername);
    }

    @Transactional
    public void updateSpace(String name, LocalDate startDate) {
        if (name == null || name.isBlank()) {
            throw ApiException.badRequest("Give our space a name.");
        }
        spaces.update(name.trim(), startDate);
    }

    @Transactional
    public void updateProfile(UUID me, String fullName, String nickname, LocalDate birthday, String gender) {
        if (fullName == null || fullName.isBlank()) {
            throw ApiException.badRequest("Your name cannot be empty.");
        }
        members.updateProfile(me, fullName.trim(), birthday);
        if (nickname != null) {
            members.updateNickname(me, nickname.isBlank() ? null : nickname.trim());
        }
        if (gender != null) {
            String g = gender.trim().toLowerCase(java.util.Locale.ROOT);
            if (!g.isEmpty() && !java.util.Set.of("male", "female", "other").contains(g)) {
                throw ApiException.badRequest("Unknown gender.");
            }
            members.updateGender(me, g.isEmpty() ? null : g);
        }
    }

    /**
     * Deletes my account, my items and my sign-ins. If my partner stays, a new invite code lets
     * them invite someone again; if nobody is left, the space is reset to brand new.
     */
    @Transactional
    public void leave(UUID me) {
        leaveRequests.clear();
        members.delete(me);
        if (members.count() == 0) {
            spaces.delete();
        } else {
            spaces.setInviteCode(InviteCodes.generate());
        }
    }

    /** Asking to leave while my partner is here: they must approve. */
    @Transactional
    public void requestLeave(UUID me) {
        if (members.count() < 2) {
            throw ApiException.badRequest("You're the only one here, so you can leave straight away.");
        }
        leaveRequests.current().filter(r -> !r.by().equals(me)).ifPresent(r -> {
            throw ApiException.conflict("Your partner has asked to leave. Answer their request first.");
        });
        leaveRequests.create(me);
    }

    /** My partner's request to leave, approved by me: their account and what they added are removed. */
    @Transactional
    public UUID approveLeave(UUID me) {
        LeaveRequests.LeaveRequest r = leaveRequests.current()
                .orElseThrow(() -> ApiException.notFound("Nobody has asked to leave."));
        if (r.by().equals(me)) {
            throw ApiException.forbidden("Your partner has to approve this, not you.");
        }
        leave(r.by());
        return r.by();
    }

    /** Calls off a request to leave: the asker changed their mind, or the partner said no. */
    @Transactional
    public Optional<UUID> cancelLeave() {
        Optional<UUID> by = leaveRequests.current().map(LeaveRequests.LeaveRequest::by);
        leaveRequests.clear();
        return by;
    }

    public boolean alone() {
        return members.count() < 2;
    }

    private Member newMember(String username, String password, String displayName, OffsetDateTime now) {
        String name = normalize(username);
        if (!name.matches(USERNAME_RULE)) {
            throw ApiException.badRequest("Usernames are 3 to 40 letters, numbers, dots, dashes or underscores.");
        }
        if (password == null || password.length() < 8) {
            throw ApiException.badRequest("Passwords need at least 8 characters.");
        }
        return new Member(UUID.randomUUID(), name, passwords.encode(password), displayName.trim(), null, now);
    }

    private static String normalize(String username) {
        return username == null ? "" : username.trim().toLowerCase(Locale.ROOT);
    }
}
