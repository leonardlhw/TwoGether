package app.twogether;

import app.twogether.config.DatabaseUrl;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
public class TwoGetherApplication {

	public static void main(String[] args) {
		DatabaseUrl.apply(); // a Neon-style postgresql:// link in DATABASE_URL or server/.env
		SpringApplication.run(TwoGetherApplication.class, args);
	}

}
